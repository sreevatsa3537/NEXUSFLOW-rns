import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { MouseEvent } from 'react'
import * as CANNON from 'cannon-es'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { VEHICLE_SPEED_MULTIPLIER, type Graph, type Intersection, type Road } from '../../engine/graph'

interface Props {
  graph: Graph
  path: string[]
  edges: Road[]
  altPath: string[]
  altEdges: Road[]
  selectedRoadId: string | null
  emergencyMode: boolean
  onRoadClick: (road: Road, event: MouseEvent<HTMLCanvasElement>) => void
  onSVGClick: () => void
}

interface RoadVisual {
  road: Road
  group: THREE.Group
  hitArea: THREE.Mesh
  flowLine: THREE.Mesh
}

interface TrafficVehicle {
  object: THREE.Group
  body: CANNON.Body
  curve: THREE.Curve<THREE.Vector3>
  phase: number
  speed: number
  direction: 1 | -1
  laneOffset: number
  yaw: number
}

const WORLD_SCALE = 0.55
const ROAD_WIDTH = 2.1
const ROAD_SURFACE_Y = 0.035
const MAIN_CAR_SCALE = 0.78
const MAIN_CAR_COLLIDER = new CANNON.Vec3(1.05, 0.3, 0.56)
const TRAFFIC_CAR_COLLIDER = new CANNON.Vec3(0.52, 0.22, 0.28)
const PHYSICS_UP = new CANNON.Vec3(0, 1, 0)
const PHYSICS_STEP = 1 / 60

const BUILDING_LOTS = [
  { x: 8, y: 29, w: 6, d: 5, floors: 15 },
  { x: 84, y: 28, w: 6, d: 5, floors: 19 },
  { x: 8, y: 61, w: 7, d: 6, floors: 17 },
  { x: 91, y: 72, w: 7, d: 5, floors: 13 },
  { x: 40, y: 8, w: 6, d: 5, floors: 12 },
  { x: 55, y: 92, w: 7, d: 6, floors: 18 },
  { x: 74, y: 87, w: 6, d: 5, floors: 11 },
  { x: 9, y: 90, w: 6, d: 5, floors: 13 },
  { x: 93, y: 10, w: 5, d: 4, floors: 16 },
  { x: 12, y: 11, w: 5, d: 4, floors: 10 },
  { x: 87, y: 89, w: 5, d: 4, floors: 12 },
  { x: 5, y: 46, w: 4, d: 4, floors: 9 },
  { x: 95, y: 48, w: 4, d: 4, floors: 11 },
  { x: 34, y: 96, w: 5, d: 4, floors: 14 },
  { x: 18, y: 10, w: 6, d: 5, floors: 8 },
  { x: 68, y: 9, w: 7, d: 5, floors: 12 },
  { x: 77, y: 32, w: 5, d: 6, floors: 10 },
  { x: 7, y: 72, w: 6, d: 5, floors: 11 },
  { x: 38, y: 90, w: 6, d: 5, floors: 9 },
  { x: 70, y: 91, w: 7, d: 5, floors: 14 },
  { x: 95, y: 64, w: 5, d: 6, floors: 8 },
  { x: 4, y: 12, w: 4, d: 5, floors: 7 },
  { x: 96, y: 90, w: 5, d: 4, floors: 10 },
  { x: 31, y: 6, w: 5, d: 4, floors: 9 },
  { x: 62, y: 53, w: 5, d: 5, floors: 8 },
]

const TRAFFIC_COLORS = {
  low: 0x13b98a,
  medium: 0xf3ad35,
  high: 0xf24b5b,
  closed: 0x657184,
}

const MOTION_BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0 },
    uDirection: { value: new THREE.Vector2(0, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform vec2 uDirection;
    varying vec2 vUv;

    void main() {
      vec4 color = vec4(0.0);
      float weightSum = 0.0;
      for (int i = 0; i < 9; i++) {
        float offset = (float(i) / 8.0) - 0.5;
        float weight = 1.0 - abs(offset) * 0.65;
        color += texture2D(tDiffuse, vUv + uDirection * uStrength * offset) * weight;
        weightSum += weight;
      }
      gl_FragColor = color / weightSum;
    }
  `,
}

function toWorldPosition(intersections: ReadonlyMap<string, Intersection>, nodeId: string): THREE.Vector3 | null {
  const node = intersections.get(nodeId)
  if (!node) return null
  return new THREE.Vector3(
    (node.x - 50) * WORLD_SCALE,
    0.08,
    (node.y - 50) * WORLD_SCALE,
  )
}

function createCar() {
  const car = new THREE.Group()
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x12b8cf,
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18,
  })
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x101923, metalness: 0.35, roughness: 0.5 })
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0b2430,
    emissive: 0x06151c,
    metalness: 0.58,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  })
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x090d12, roughness: 0.8 })
  const rimMaterial = new THREE.MeshStandardMaterial({ color: 0x9caab5, metalness: 0.82, roughness: 0.28 })
  const wheelGroups: THREE.Group[] = []
  const frontWheelGroups: THREE.Group[] = []

  const addBox = (
    geometry: THREE.BoxGeometry,
    material: THREE.Material,
    position: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...position)
    mesh.castShadow = true
    mesh.receiveShadow = true
    car.add(mesh)
    return mesh
  }

  const bodyShape = new THREE.Shape()
  bodyShape.moveTo(-1.72, 0.35)
  bodyShape.lineTo(1.68, 0.35)
  bodyShape.lineTo(1.9, 0.53)
  bodyShape.lineTo(1.52, 0.83)
  bodyShape.lineTo(0.82, 0.94)
  bodyShape.lineTo(-1.08, 0.91)
  bodyShape.lineTo(-1.72, 0.72)
  bodyShape.closePath()
  const bodyGeometry = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.48,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.07,
    bevelThickness: 0.06,
  })
  bodyGeometry.translate(0, 0, -0.74)
  const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
  body.castShadow = true
  body.receiveShadow = true
  car.add(body)

  const cabinShape = new THREE.Shape()
  cabinShape.moveTo(-1.03, 0.83)
  cabinShape.lineTo(0.86, 0.84)
  cabinShape.lineTo(0.43, 1.52)
  cabinShape.lineTo(-0.4, 1.52)
  cabinShape.lineTo(-0.95, 1.12)
  cabinShape.closePath()
  const cabinGeometry = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.035,
    bevelThickness: 0.035,
  })
  cabinGeometry.translate(0, 0, -0.59)
  const cabin = new THREE.Mesh(cabinGeometry, bodyMaterial)
  cabin.castShadow = true
  cabin.receiveShadow = true
  car.add(cabin)

  addBox(new THREE.BoxGeometry(1.28, 0.055, 0.64), darkMaterial, [-0.08, 1.535, 0])
  addBox(new THREE.BoxGeometry(0.13, 0.12, 0.22), darkMaterial, [0.62, 0.95, 0.79])
  addBox(new THREE.BoxGeometry(0.13, 0.12, 0.22), darkMaterial, [0.62, 0.95, -0.79])
  addBox(new THREE.BoxGeometry(0.16, 0.11, 1.25), darkMaterial, [1.73, 0.42, 0])
  addBox(new THREE.BoxGeometry(0.14, 0.1, 1.45), darkMaterial, [-1.72, 0.38, 0])
  addBox(new THREE.BoxGeometry(0.3, 0.16, 0.05), darkMaterial, [1.84, 0.54, 0])
  addBox(new THREE.BoxGeometry(0.76, 0.16, 0.05), darkMaterial, [-1.83, 0.55, 0])
  addBox(new THREE.BoxGeometry(0.34, 0.08, 0.5), darkMaterial, [1.84, 0.64, 0])
  addBox(new THREE.BoxGeometry(1.8, 0.08, 0.045), darkMaterial, [-0.15, 0.51, 0.75])
  addBox(new THREE.BoxGeometry(1.8, 0.08, 0.045), darkMaterial, [-0.15, 0.51, -0.75])
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x80939e, metalness: 0.8, roughness: 0.3 })
  const plateMaterial = new THREE.MeshStandardMaterial({
    color: 0xc3d1d8,
    emissive: 0x31404a,
    emissiveIntensity: 0.28,
    metalness: 0.35,
    roughness: 0.42,
  })
  addBox(new THREE.BoxGeometry(0.035, 0.14, 0.42), plateMaterial, [-1.815, 0.55, 0])
  addBox(new THREE.BoxGeometry(0.06, 0.055, 0.72), darkMaterial, [-1.67, 1.02, 0])
  for (const side of [-1, 1]) {
    addBox(new THREE.BoxGeometry(0.22, 0.035, 0.025), trimMaterial, [-0.38, 0.88, side * 0.765])
    addBox(new THREE.BoxGeometry(0.035, 0.28, 0.018), darkMaterial, [0.52, 0.72, side * 0.754])
  }

  for (const side of [-1, 1]) {
    addBox(new THREE.BoxGeometry(0.68, 0.32, 0.035), glassMaterial, [-0.12, 1.19, side * 0.615])
  }
  addBox(new THREE.BoxGeometry(0.035, 0.32, 0.92), glassMaterial, [-1.04, 1.18, 0])
  addBox(new THREE.BoxGeometry(0.035, 0.32, 0.92), glassMaterial, [0.79, 1.18, 0])
  addBox(new THREE.BoxGeometry(0.08, 0.12, 1.18), darkMaterial, [0.66, 1.07, 0])
  addBox(new THREE.BoxGeometry(0.08, 0.12, 1.18), darkMaterial, [-0.94, 1.07, 0])
  addBox(new THREE.BoxGeometry(0.08, 0.2, 0.9), darkMaterial, [1.76, 0.54, 0])
  addBox(new THREE.BoxGeometry(0.08, 0.18, 1.48), darkMaterial, [-1.76, 0.51, 0])

  const tireGeometry = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 20)
  const rimGeometry = new THREE.CylinderGeometry(0.21, 0.21, 0.27, 16)
  for (const x of [-1.06, 1.05]) {
    for (const z of [-0.81, 0.81]) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.39, 0.055, 7, 18, Math.PI),
        darkMaterial,
      )
      arch.position.set(x, 0.38, z * 0.91)
      arch.castShadow = true
      car.add(arch)
      const wheel = new THREE.Group()
      wheel.position.set(x, 0.38, z)
      const tire = new THREE.Mesh(tireGeometry, wheelMaterial)
      tire.rotation.x = Math.PI / 2
      tire.castShadow = true
      wheel.add(tire)
      const rim = new THREE.Mesh(rimGeometry, rimMaterial)
      rim.rotation.x = Math.PI / 2
      wheel.add(rim)
      car.add(wheel)
      wheelGroups.push(wheel)
      if (x > 0) frontWheelGroups.push(wheel)
    }
  }

  const headlightMaterial = new THREE.MeshStandardMaterial({
    color: 0xcdfaff,
    emissive: 0x72efff,
    emissiveIntensity: 3,
  })
  const tailLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff244d,
    emissive: 0xff153e,
    emissiveIntensity: 2,
  })
  for (const z of [-0.52, 0.52]) {
    addBox(new THREE.BoxGeometry(0.08, 0.19, 0.28), headlightMaterial, [1.7, 0.66, z])
    addBox(new THREE.BoxGeometry(0.08, 0.16, 0.24), tailLightMaterial, [-1.7, 0.66, z])
  }

  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.12, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xff2a5f, emissive: 0xff174b, emissiveIntensity: 3 }),
  )
  beacon.position.set(-0.1, 1.65, 0)
  beacon.visible = false
  car.add(beacon)

  const motionBlurGroups = [
    createCarAfterimage([body, cabin], 0.4, 0.08),
    createCarAfterimage([body, cabin], 0.85, 0.04),
  ]
  for (const motionBlurGroup of motionBlurGroups) car.add(motionBlurGroup)

  return { car, bodyMaterial, beacon, wheelGroups, frontWheelGroups, motionBlurGroups }
}

function createCarAfterimage(
  sourceMeshes: THREE.Mesh[],
  offset: number,
  opacity: number,
): THREE.Group {
  const afterimage = new THREE.Group()
  afterimage.position.x = -offset
  afterimage.visible = false

  for (const source of sourceMeshes) {
    const silhouette = new THREE.Mesh(
      source.geometry,
      new THREE.MeshBasicMaterial({
        color: 0x35dfff,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    silhouette.position.copy(source.position)
    silhouette.rotation.copy(source.rotation)
    silhouette.scale.copy(source.scale)
    afterimage.add(silhouette)
  }

  return afterimage
}

function addCityBuildings(scene: THREE.Scene) {
  const windowPlacements: Array<{ position: THREE.Vector3; rotationY: number; color: THREE.Color }> = []
  const floorBands: Array<{ x: number; y: number; z: number; width: number; depth: number }> = []
  const windowGeometry = new THREE.BoxGeometry(0.28, 0.3, 0.045)
  const windowMaterial = new THREE.MeshStandardMaterial({
    color: 0xe7f5ff,
    emissive: 0xffc875,
    emissiveIntensity: 0.42,
    roughness: 0.35,
    metalness: 0.2,
  })
  const dummy = new THREE.Object3D()

  BUILDING_LOTS.forEach((lot, index) => {
    const width = lot.w * WORLD_SCALE
    const depth = lot.d * WORLD_SCALE
    const height = lot.floors * 0.55
    const x = (lot.x - 50) * WORLD_SCALE
    const z = (lot.y - 50) * WORLD_SCALE
    const sideMaterial = new THREE.MeshStandardMaterial({
      color: index % 3 === 0 ? 0x31546c : 0x28465e,
      roughness: 0.6,
      metalness: 0.36,
    })
    const frontMaterial = new THREE.MeshStandardMaterial({
      color: index % 2 === 0 ? 0x3a647e : 0x315871,
      roughness: 0.48,
      metalness: 0.4,
    })
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x344c60, roughness: 0.65, metalness: 0.3 })
    const podiumMaterial = new THREE.MeshStandardMaterial({ color: 0x1c2a38, roughness: 0.78, metalness: 0.2 })
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.48, 0.55, depth + 0.48),
      podiumMaterial,
    )
    podium.position.set(x, 0.14, z)
    podium.castShadow = true
    podium.receiveShadow = true
    scene.add(podium)

    const building = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      [sideMaterial, sideMaterial, roofMaterial, sideMaterial, frontMaterial, sideMaterial],
    )
    building.position.set(x, height / 2 - 0.12, z)
    building.castShadow = true
    building.receiveShadow = true
    scene.add(building)

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.18, depth + 0.14), roofMaterial)
    roof.position.set(x, height - 0.08, z)
    roof.castShadow = true
    scene.add(roof)

    for (let floor = 3; floor < lot.floors; floor += 4) {
      floorBands.push({ x, y: floor * 0.55, z, width: width + 0.07, depth: depth + 0.07 })
    }

    const floors = Math.floor(height / 0.9)
    for (let floor = 0; floor < floors; floor++) {
      const y = 0.55 + floor * 0.9
      for (let offset = -width / 2 + 0.42; offset < width / 2 - 0.16; offset += 0.68) {
        const warm = (index + floor + Math.round(offset * 10)) % 5 === 0
        const color = warm ? new THREE.Color(0xffc875) : new THREE.Color(0x61d8e9)
        windowPlacements.push(
          { position: new THREE.Vector3(x + offset, y, z + depth / 2 + 0.03), rotationY: 0, color },
          { position: new THREE.Vector3(x + offset, y, z - depth / 2 - 0.03), rotationY: Math.PI, color },
        )
      }
      for (let offset = -depth / 2 + 0.42; offset < depth / 2 - 0.16; offset += 0.68) {
        const color = (index + floor) % 4 === 0 ? new THREE.Color(0xffc875) : new THREE.Color(0x61d8e9)
        windowPlacements.push(
          { position: new THREE.Vector3(x + width / 2 + 0.03, y, z + offset), rotationY: Math.PI / 2, color },
          { position: new THREE.Vector3(x - width / 2 - 0.03, y, z + offset), rotationY: -Math.PI / 2, color },
        )
      }
    }

    const rooftopUnit = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.26, 0.72, depth * 0.3),
      new THREE.MeshStandardMaterial({ color: 0x263a4d, metalness: 0.55, roughness: 0.55 }),
    )
    rooftopUnit.position.set(x + width * 0.18, height + 0.35, z - depth * 0.12)
    rooftopUnit.castShadow = true
    scene.add(rooftopUnit)

    if (index % 3 === 0) {
      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.045, 1.25, 6),
        new THREE.MeshStandardMaterial({ color: 0x8799a6, metalness: 0.82, roughness: 0.24 }),
      )
      antenna.position.set(x - width * 0.24, height + 0.62, z + depth * 0.2)
      antenna.castShadow = true
      scene.add(antenna)
    }
  })

  const bandMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x7291a5, roughness: 0.52, metalness: 0.42 }),
    floorBands.length,
  )
  floorBands.forEach((band, index) => {
    dummy.position.set(band.x, band.y, band.z)
    dummy.scale.set(band.width, 0.045, band.depth)
    dummy.updateMatrix()
    bandMesh.setMatrixAt(index, dummy.matrix)
  })
  bandMesh.instanceMatrix.needsUpdate = true
  bandMesh.castShadow = false
  bandMesh.receiveShadow = true
  scene.add(bandMesh)

  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, windowPlacements.length)
  windowPlacements.forEach((window, index) => {
    dummy.position.copy(window.position)
    dummy.rotation.set(0, window.rotationY, 0)
    dummy.updateMatrix()
    windows.setMatrixAt(index, dummy.matrix)
    windows.setColorAt(index, window.color)
  })
  windows.count = windowPlacements.length
  windows.instanceMatrix.needsUpdate = true
  if (windows.instanceColor) windows.instanceColor.needsUpdate = true
  windows.castShadow = false
  windows.receiveShadow = false
  scene.add(windows)
}

function addStreetTrees(scene: THREE.Scene, graph: Graph) {
  const roadSegments = graph.roads.flatMap(road => {
    const from = toWorldPosition(graph.intersections, road.from)
    const to = toWorldPosition(graph.intersections, road.to)
    return from && to ? [{ from, to }] : []
  })
  const treeSpots: Array<{ x: number; z: number }> = []

  for (let x = -26; x <= 26; x += 4.5) {
    for (let z = -26; z <= 26; z += 4.5) {
      const nearRoad = roadSegments.some(({ from, to }) => {
        const segment = new THREE.Vector2(to.x - from.x, to.z - from.z)
        const offset = new THREE.Vector2(x - from.x, z - from.z)
        const t = THREE.MathUtils.clamp(offset.dot(segment) / segment.lengthSq(), 0, 1)
        const closest = new THREE.Vector2(from.x, from.z).addScaledVector(segment, t)
        return closest.distanceTo(new THREE.Vector2(x, z)) < ROAD_WIDTH * 0.68 + 0.35
      })
      const inBuildingLot = BUILDING_LOTS.some(lot =>
        Math.abs(x - (lot.x - 50) * WORLD_SCALE) < lot.w * WORLD_SCALE * 0.5 + 0.9
        && Math.abs(z - (lot.y - 50) * WORLD_SCALE) < lot.d * WORLD_SCALE * 0.5 + 0.9,
      )
      if (!nearRoad && !inBuildingLot) treeSpots.push({ x, z })
    }
  }

  if (!treeSpots.length) return

  const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.2, 1.25, 7)
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x58402f, roughness: 0.96 })
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treeSpots.length)
  const canopyGeometry = new THREE.IcosahedronGeometry(0.9, 1)
  const canopyMaterial = new THREE.MeshStandardMaterial({
    color: 0x347a50,
    emissive: 0x0b2412,
    emissiveIntensity: 0.5,
    roughness: 0.93,
  })
  const canopy = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, treeSpots.length * 3)
  const dummy = new THREE.Object3D()

  treeSpots.forEach(({ x, z }, index) => {
    dummy.position.set(x, 0.58, z)
    dummy.rotation.set(0, (index * 1.71) % Math.PI, 0)
    dummy.scale.setScalar(1)
    dummy.updateMatrix()
    trunks.setMatrixAt(index, dummy.matrix)

    for (let layer = 0; layer < 3; layer++) {
      dummy.position.set(x, 1.45 + layer * 0.38, z)
      dummy.scale.set(
        0.92 - layer * 0.12,
        0.85 - layer * 0.1,
        0.92 - layer * 0.12,
      )
      dummy.rotation.set(0, (index + layer) * 0.8, 0)
      dummy.updateMatrix()
      const instanceIndex = index * 3 + layer
      canopy.setMatrixAt(instanceIndex, dummy.matrix)
      canopy.setColorAt(
        instanceIndex,
        new THREE.Color(layer === 0 ? 0x346c47 : index % 2 ? 0x43845b : 0x4a9163),
      )
    }
  })

  trunks.instanceMatrix.needsUpdate = true
  canopy.instanceMatrix.needsUpdate = true
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true
  trunks.castShadow = true
  canopy.castShadow = true
  trunks.receiveShadow = true
  canopy.receiveShadow = true
  scene.add(trunks, canopy)
}

function createRoadVisuals(scene: THREE.Scene, graph: Graph): RoadVisual[] {
  const visuals: RoadVisual[] = []
  const roadBodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x222b35,
    roughness: 0.9,
    metalness: 0.08,
  })
  const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0xa2b4c0, roughness: 0.72, metalness: 0.18 })

  for (const road of graph.roads) {
    const from = toWorldPosition(graph.intersections, road.from)
    const to = toWorldPosition(graph.intersections, road.to)
    if (!from || !to) continue

    const length = from.distanceTo(to)
    const curve = makeRoadCurve(from, to, road.id)
    const segments = Math.max(24, Math.ceil(length * 7))
    const group = new THREE.Group()

    const body = new THREE.Mesh(
      createRibbonGeometry(curve, ROAD_WIDTH, segments),
      roadBodyMaterial,
    )
    body.material.side = THREE.DoubleSide
    body.receiveShadow = true
    group.add(body)

    for (const side of [-1, 1]) {
      const curbCurve = offsetRoadCurve(curve, side * (ROAD_WIDTH / 2 - 0.06), 0.085, segments)
      const edge = new THREE.Mesh(
        new THREE.TubeGeometry(curbCurve, segments, 0.045, 6, false),
        edgeMaterial,
      )
      group.add(edge)
    }

    const flowLine = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segments, 0.027, 6, false),
      new THREE.MeshStandardMaterial({ color: TRAFFIC_COLORS[road.trafficLevel], emissive: TRAFFIC_COLORS[road.trafficLevel], emissiveIntensity: 0.3 }),
    )
    group.add(flowLine)

    const hitArea = new THREE.Mesh(
      createRibbonGeometry(curve, ROAD_WIDTH * 1.4, segments),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, colorWrite: false, side: THREE.DoubleSide }),
    )
    hitArea.position.y = 0.12
    hitArea.userData.road = road
    group.add(hitArea)
    scene.add(group)

    if (road.trafficLevel === 'closed') {
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.7, ROAD_WIDTH * 0.88),
        new THREE.MeshStandardMaterial({ color: 0xf04455, emissive: 0x5b111a, emissiveIntensity: 0.8 }),
      )
      const middle = curve.getPointAt(0.5)
      barrier.position.set(middle.x, 0.45, middle.z)
      barrier.rotation.y = Math.atan2(-curve.getTangentAt(0.5).z, curve.getTangentAt(0.5).x)
      barrier.castShadow = true
      group.add(barrier)
    }
    visuals.push({ road, group, hitArea, flowLine })
  }

  return visuals
}

function createTrafficCar(index: number): THREE.Group {
  const car = new THREE.Group()
  const bodyColors = [0x9a4939, 0xd7b65a, 0x687d8b, 0x4f7564, 0x75658a, 0xd5d9dc]
  const paint = new THREE.MeshStandardMaterial({
    color: bodyColors[index % bodyColors.length],
    metalness: 0.58,
    roughness: 0.3,
  })
  const glass = new THREE.MeshStandardMaterial({
    color: 0x132b38,
    metalness: 0.35,
    roughness: 0.16,
  })
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101419, roughness: 0.82 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.48, 1.16), paint)
  body.position.y = 0.47
  body.castShadow = true
  car.add(body)

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.52, 0.92), glass)
  cabin.position.set(-0.15, 0.94, 0)
  cabin.castShadow = true
  car.add(cabin)

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.82), paint)
  roof.position.set(-0.16, 1.22, 0)
  car.add(roof)

  const wheelGeometry = new THREE.CylinderGeometry(0.19, 0.19, 0.13, 10)
  for (const x of [-0.68, 0.7]) {
    for (const z of [-0.61, 0.61]) {
      const wheel = new THREE.Mesh(wheelGeometry, rubber)
      wheel.rotation.x = Math.PI / 2
      wheel.position.set(x, 0.29, z)
      car.add(wheel)
    }
  }

  const headlight = new THREE.MeshStandardMaterial({ color: 0xe9fbff, emissive: 0xb9edff, emissiveIntensity: 1.5 })
  const tailLight = new THREE.MeshStandardMaterial({ color: 0xf54255, emissive: 0xff1e36, emissiveIntensity: 1.2 })
  for (const z of [-0.38, 0.38]) {
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.22), headlight)
    front.position.set(1.09, 0.57, z)
    car.add(front)
    const rear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.22), tailLight)
    rear.position.set(-1.09, 0.57, z)
    car.add(rear)
  }

  car.scale.setScalar(0.48)
  return car
}

function createPhysicsWorld() {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, 0, 0) })
  world.broadphase = new CANNON.SAPBroadphase(world)
  const solver = new CANNON.GSSolver()
  solver.iterations = 12
  world.solver = solver
  world.defaultContactMaterial.friction = 0.04
  world.defaultContactMaterial.restitution = 0
  return world
}

function createVehicleBody(
  world: CANNON.World,
  position: THREE.Vector3,
  halfExtents: CANNON.Vec3,
  yaw: number,
  mass: number,
) {
  const body = new CANNON.Body({
    mass,
    position: new CANNON.Vec3(position.x, position.y, position.z),
  })
  body.addShape(new CANNON.Box(halfExtents))
  body.linearDamping = 0.08
  body.angularDamping = 1
  body.fixedRotation = true
  body.updateMassProperties()
  body.quaternion.setFromAxisAngle(PHYSICS_UP, yaw)
  world.addBody(body)
  return body
}

function createMainVehicleBody(
  world: CANNON.World,
  routeCurve: THREE.Curve<THREE.Vector3>,
) {
  const position = routeCurve.getPointAt(0)
  position.y = ROAD_SURFACE_Y + MAIN_CAR_COLLIDER.y
  const tangent = routeCurve.getTangentAt(0)
  const yaw = Math.atan2(-tangent.z, tangent.x)
  return createVehicleBody(world, position, MAIN_CAR_COLLIDER, yaw, 4)
}

function createTrafficVehicles(graph: Graph, world: CANNON.World): TrafficVehicle[] {
  return graph.roads
    .filter(road => road.trafficLevel !== 'closed')
    .filter((_, index) => index % 2 === 0)
    .slice(0, 9)
    .flatMap((road, index) => {
      const from = toWorldPosition(graph.intersections, road.from)
      const to = toWorldPosition(graph.intersections, road.to)
      if (!from || !to) return []
      const direction: 1 | -1 = index % 2 === 0 ? 1 : -1
      const curve = makeRoadCurve(from, to, road.id)
      const phase = (index * 0.19 + 0.08) % 1
      const progress = direction === 1 ? phase : 1 - phase
      const position = curve.getPointAt(progress)
      const tangent = curve.getTangentAt(progress).multiplyScalar(direction)
      const laneOffset = 0.38
      position.x += -tangent.z * laneOffset
      position.z += tangent.x * laneOffset
      position.y = ROAD_SURFACE_Y + TRAFFIC_CAR_COLLIDER.y
      const yaw = Math.atan2(-tangent.z, tangent.x)
      const body = createVehicleBody(world, position, TRAFFIC_CAR_COLLIDER, yaw, 1)
      return [{
        object: createTrafficCar(index),
        body,
        curve,
        phase,
        speed: 0.055 + (index % 3) * 0.012,
        direction,
        laneOffset,
        yaw,
      }]
    })
}

function disposeObjectResources(root: THREE.Object3D) {
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) material.dispose()
  })
}

function styleRoadVisual(visual: RoadVisual, color: number, intensity: number) {
  const material = visual.flowLine.material as THREE.MeshStandardMaterial
  material.color.setHex(color)
  material.emissive.setHex(color)
  material.emissiveIntensity = intensity
  material.needsUpdate = true
}

function makeRouteCurve(intersections: ReadonlyMap<string, Intersection>, path: string[]) {
  const points = path
    .map(nodeId => toWorldPosition(intersections, nodeId))
    .filter((point): point is THREE.Vector3 => point !== null)
  if (points.length < 2) return null
  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}

function makeRoadCurve(from: THREE.Vector3, to: THREE.Vector3, roadId: string) {
  const direction = to.clone().sub(from)
  const length = direction.length()
  const perpendicular = new THREE.Vector3(-direction.z, 0, direction.x).normalize()
  const bendSign = roadId.split('').reduce((sum, character) => sum + character.charCodeAt(0), 0) % 2 ? 1 : -1
  const control = from.clone().add(to).multiplyScalar(0.5)
  control.addScaledVector(perpendicular, bendSign * Math.min(0.85, length * 0.075))
  control.y = 0.035
  from.y = 0.035
  to.y = 0.035
  return new THREE.QuadraticBezierCurve3(from, control, to)
}

function createRibbonGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  width: number,
  segments: number,
): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const point = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const side = new THREE.Vector3()

  for (let index = 0; index <= segments; index++) {
    const t = index / segments
    curve.getPointAt(t, point)
    curve.getTangentAt(t, tangent)
    side.set(-tangent.z, 0, tangent.x).normalize().multiplyScalar(width / 2)
    positions.push(
      point.x + side.x, point.y, point.z + side.z,
      point.x - side.x, point.y, point.z - side.z,
    )
    if (index < segments) {
      const start = index * 2
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function offsetRoadCurve(
  curve: THREE.Curve<THREE.Vector3>,
  offset: number,
  height: number,
  segments: number,
): THREE.CatmullRomCurve3 {
  const points: THREE.Vector3[] = []
  for (let index = 0; index <= segments; index++) {
    const t = index / segments
    const point = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t)
    point.x += -tangent.z * offset
    point.z += tangent.x * offset
    point.y = height
    points.push(point)
  }
  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}

export function CityMap({
  graph,
  path,
  edges,
  altPath,
  altEdges,
  selectedRoadId,
  emergencyMode,
  onRoadClick,
  onSVGClick,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const composerRef = useRef<EffectComposer | null>(null)
  const blurPassRef = useRef<ShaderPass | null>(null)
  const physicsWorldRef = useRef<CANNON.World | null>(null)
  const mainVehicleBodyRef = useRef<CANNON.Body | null>(null)
  const carRef = useRef<THREE.Group | null>(null)
  const bodyMaterialRef = useRef<THREE.MeshPhysicalMaterial | null>(null)
  const beaconRef = useRef<THREE.Mesh | null>(null)
  const wheelGroupsRef = useRef<THREE.Group[]>([])
  const frontWheelGroupsRef = useRef<THREE.Group[]>([])
  const motionBlurGroupsRef = useRef<THREE.Group[]>([])
  const roadVisualsRef = useRef<RoadVisual[]>([])
  const trafficVehiclesRef = useRef<TrafficVehicle[]>([])
  const routeMeshRef = useRef<THREE.Mesh | null>(null)
  const altRouteMeshRef = useRef<THREE.Mesh | null>(null)
  const progressRef = useRef(0)
  const previousProgressRef = useRef(0)
  const previousVehiclePositionRef = useRef(new THREE.Vector3())
  const raycasterRef = useRef(new THREE.Raycaster())
  const pointerRef = useRef(new THREE.Vector2())
  const callbackRef = useRef({ onRoadClick, onSVGClick })
  const intersections = graph.intersections
  const roadsRef = useRef(graph.roads)
  const routeCurve = useMemo(() => makeRouteCurve(intersections, path), [intersections, path])
  const alternativeCurve = useMemo(() => makeRouteCurve(intersections, altPath), [intersections, altPath])

  useEffect(() => {
    callbackRef.current = { onRoadClick, onSVGClick }
  }, [onRoadClick, onSVGClick])

  useEffect(() => {
    roadsRef.current = graph.roads
  }, [graph.roads])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x070c13)
    scene.fog = new THREE.Fog(0x070c13, 45, 115)

    const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 180)
    camera.position.set(0, 20, 32)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap

    scene.add(new THREE.HemisphereLight(0xa6c8e8, 0x263344, 2.7))
    scene.add(new THREE.AmbientLight(0x7898b8, 0.9))
    const moonLight = new THREE.DirectionalLight(0xc5e7ff, 3.1)
    moonLight.position.set(-18, 32, 16)
    moonLight.castShadow = true
    moonLight.shadow.mapSize.set(2048, 2048)
    moonLight.shadow.camera.left = -38
    moonLight.shadow.camera.right = 38
    moonLight.shadow.camera.top = 38
    moonLight.shadow.camera.bottom = -38
    moonLight.shadow.bias = -0.0004
    scene.add(moonLight)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.MeshStandardMaterial({ color: 0x1b2a38, roughness: 0.95, metalness: 0.08 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.13
    ground.receiveShadow = true
    scene.add(ground)

    const grid = new THREE.GridHelper(88, 44, 0x24495b, 0x172d3a)
    grid.position.y = -0.115
    const gridMaterial = grid.material as THREE.Material
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.24
    scene.add(grid)

    for (const node of intersections.values()) {
      const position = toWorldPosition(intersections, node.id)
      if (!position) continue
      const isEmergencyNode = Boolean(node.isEmergency)
      const nodeColor = isEmergencyNode ? 0xff315f : 0x2d8194
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(isEmergencyNode ? 0.45 : 0.32, 18, 14),
        new THREE.MeshStandardMaterial({
          color: nodeColor,
          emissive: nodeColor,
          emissiveIntensity: isEmergencyNode ? 1.25 : 0.55,
          roughness: 0.28,
          metalness: 0.38,
        }),
      )
      marker.position.set(position.x, 0.42, position.z)
      marker.castShadow = true
      scene.add(marker)

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(isEmergencyNode ? 0.78 : 0.58, 0.035, 8, 36),
        new THREE.MeshStandardMaterial({ color: nodeColor, emissive: nodeColor, emissiveIntensity: 0.45 }),
      )
      ring.rotation.x = Math.PI / 2
      ring.position.set(position.x, 0.09, position.z)
      scene.add(ring)
    }

    addCityBuildings(scene)
    addStreetTrees(scene, { intersections, roads: roadsRef.current })
    const { car, bodyMaterial, beacon, wheelGroups, frontWheelGroups, motionBlurGroups } = createCar()
    car.scale.setScalar(MAIN_CAR_SCALE)
    car.visible = false
    car.castShadow = true
    scene.add(car)

    const physicsWorld = createPhysicsWorld()
    const composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    const blurPass = new ShaderPass(MOTION_BLUR_SHADER)
    composer.addPass(blurPass)

    sceneRef.current = scene
    cameraRef.current = camera
    rendererRef.current = renderer
    composerRef.current = composer
    blurPassRef.current = blurPass
    physicsWorldRef.current = physicsWorld
    carRef.current = car
    bodyMaterialRef.current = bodyMaterial
    beaconRef.current = beacon
    wheelGroupsRef.current = wheelGroups
    frontWheelGroupsRef.current = frontWheelGroups
    motionBlurGroupsRef.current = motionBlurGroups

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, rect.width)
      const height = Math.max(1, rect.height)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      composer.setSize(width, height)
    }
    resize()
    window.addEventListener('resize', resize)

    return () => {
      window.removeEventListener('resize', resize)
      composer.dispose()
      renderer.dispose()
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of materials) material.dispose()
      })
      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
      composerRef.current = null
      blurPassRef.current = null
      physicsWorldRef.current = null
      mainVehicleBodyRef.current = null
      carRef.current = null
      roadVisualsRef.current = []
      trafficVehiclesRef.current = []
    }
  }, [intersections])

  useEffect(() => {
    const world = physicsWorldRef.current
    if (!world || !routeCurve) return

    const body = createMainVehicleBody(world, routeCurve)
    mainVehicleBodyRef.current = body
    previousVehiclePositionRef.current.set(body.position.x, body.position.y, body.position.z)

    return () => {
      world.removeBody(body)
      if (mainVehicleBodyRef.current === body) mainVehicleBodyRef.current = null
    }
  }, [routeCurve])

  useEffect(() => {
    let frameId = 0
    let lastTime = 0
    const cameraTarget = new THREE.Vector3()
    const desiredPosition = new THREE.Vector3()
    const desiredLookAt = new THREE.Vector3()
    const direction = new THREE.Vector3()
    const side = new THREE.Vector3()
    const nextDirection = new THREE.Vector3()
    const cameraDirection = new THREE.Vector3(1, 0, 0)
    const cameraHeight = new THREE.Vector3(0, 3.8, 0)
    const lookHeight = new THREE.Vector3(0, 0.9, 0)
    const vehiclePosition = new THREE.Vector3()
    let physicsAccumulator = 0
    let hasCameraDirection = false

    const animate = (time: number) => {
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0
      lastTime = time
      const carObject = carRef.current
      const activeCamera = cameraRef.current
      const activeBlurPass = blurPassRef.current
      const activeComposer = composerRef.current
      const physicsWorld = physicsWorldRef.current

      if (routeCurve && carObject && activeCamera && activeComposer) {
        const routeDuration = Math.max(14, routeCurve.getLength() * 0.58) / VEHICLE_SPEED_MULTIPLIER
        if (progressRef.current < 1) {
          progressRef.current = Math.min(1, progressRef.current + delta / routeDuration)
        }

        const progress = progressRef.current
        const position = routeCurve.getPointAt(progress)
        const tangent = routeCurve.getTangentAt(progress).normalize()
        direction.set(tangent.x, 0, tangent.z).normalize()
        if (direction.lengthSq() < 0.001) direction.set(1, 0, 0)

        carObject.visible = true
        const desiredYaw = Math.atan2(-direction.z, direction.x)
        const mainBody = mainVehicleBodyRef.current
        if (mainBody) {
          const speed = progress < 1 ? routeCurve.getLength() / routeDuration : 0
          const correctionX = THREE.MathUtils.clamp((position.x - mainBody.position.x) * 1.5, -1.2, 1.2)
          const correctionZ = THREE.MathUtils.clamp((position.z - mainBody.position.z) * 1.5, -1.2, 1.2)
          const response = 1 - Math.exp(-delta * 3.2)
          mainBody.velocity.x += (direction.x * speed + correctionX - mainBody.velocity.x) * response
          mainBody.velocity.y = 0
          mainBody.velocity.z += (direction.z * speed + correctionZ - mainBody.velocity.z) * response
          mainBody.quaternion.setFromAxisAngle(PHYSICS_UP, desiredYaw)
          mainBody.aabbNeedsUpdate = true
        } else {
          carObject.position.set(position.x, ROAD_SURFACE_Y, position.z)
          carObject.rotation.y = desiredYaw
        }
        const nextTangent = routeCurve.getTangentAt(Math.min(1, progress + 0.04))
        nextDirection.set(nextTangent.x, 0, nextTangent.z).normalize()
        const nextYaw = Math.atan2(-nextDirection.z, nextDirection.x)
        const steeringDelta = Math.atan2(
          Math.sin(nextYaw - desiredYaw),
          Math.cos(nextYaw - desiredYaw),
        )
        const steeringAngle = THREE.MathUtils.clamp(steeringDelta * 1.8, -0.5, 0.5)
        for (const wheel of frontWheelGroupsRef.current) wheel.rotation.y = steeringAngle

        if (!hasCameraDirection) {
          cameraDirection.copy(direction)
          hasCameraDirection = true
        } else {
          cameraDirection.lerp(direction, 1 - Math.exp(-delta * 1.7)).normalize()
        }

        const distanceTravelled = mainBody
          ? Math.hypot(
            mainBody.position.x - previousVehiclePositionRef.current.x,
            mainBody.position.z - previousVehiclePositionRef.current.z,
          )
          : (progress - previousProgressRef.current) * routeCurve.getLength()
        previousProgressRef.current = progress
        if (mainBody) {
          previousVehiclePositionRef.current.set(mainBody.position.x, mainBody.position.y, mainBody.position.z)
        }
        const wheelRotation = distanceTravelled / 0.36
        for (const wheel of wheelGroupsRef.current) wheel.rotation.z += wheelRotation
        const isMoving = distanceTravelled > 0.0005 && progress < 1
        for (const motionBlurGroup of motionBlurGroupsRef.current) {
          motionBlurGroup.visible = isMoving
        }

        if (mainBody) {
          carObject.position.set(
            mainBody.position.x,
            mainBody.position.y - MAIN_CAR_COLLIDER.y,
            mainBody.position.z,
          )
          carObject.rotation.y = desiredYaw
        }
        vehiclePosition.set(carObject.position.x, carObject.position.y, carObject.position.z)
        side.set(-cameraDirection.z, 0, cameraDirection.x)
        desiredPosition
          .copy(vehiclePosition)
          .addScaledVector(cameraDirection, -9)
          .addScaledVector(side, 0.8)
          .add(cameraHeight)
        desiredLookAt.copy(vehiclePosition).addScaledVector(cameraDirection, 9.5).add(lookHeight)
        const cameraEase = 1 - Math.exp(-delta * 2.1)
        activeCamera.position.lerp(desiredPosition, cameraEase)
        cameraTarget.lerp(desiredLookAt, cameraEase)
        activeCamera.lookAt(cameraTarget)

        if (activeBlurPass) {
          activeBlurPass.uniforms['uStrength'].value = isMoving ? 0.0025 : 0
        }
      } else if (activeCamera && activeComposer) {
        if (carRef.current) carRef.current.visible = false
        for (const motionBlurGroup of motionBlurGroupsRef.current) {
          motionBlurGroup.visible = false
        }
        desiredPosition.set(0, 22, 34)
        desiredLookAt.set(0, 0, 0)
        const cameraEase = 1 - Math.exp(-delta * 2.2)
        activeCamera.position.lerp(desiredPosition, cameraEase)
        cameraTarget.lerp(desiredLookAt, cameraEase)
        activeCamera.lookAt(cameraTarget)
        if (activeBlurPass) activeBlurPass.uniforms['uStrength'].value = 0
      }

      for (const vehicle of trafficVehiclesRef.current) {
        vehicle.phase = (vehicle.phase + delta * vehicle.speed) % 1
        const progress = vehicle.direction === 1 ? vehicle.phase : 1 - vehicle.phase
        const position = vehicle.curve.getPointAt(progress)
        const tangent = vehicle.curve.getTangentAt(progress).multiplyScalar(vehicle.direction)
        position.x += -tangent.z * vehicle.laneOffset
        position.z += tangent.x * vehicle.laneOffset
        const speed = vehicle.curve.getLength() * vehicle.speed
        const correctionX = THREE.MathUtils.clamp((position.x - vehicle.body.position.x) * 1.5, -0.8, 0.8)
        const correctionZ = THREE.MathUtils.clamp((position.z - vehicle.body.position.z) * 1.5, -0.8, 0.8)
        const response = 1 - Math.exp(-delta * 3.5)
        vehicle.body.velocity.x += (tangent.x * speed + correctionX - vehicle.body.velocity.x) * response
        vehicle.body.velocity.y = 0
        vehicle.body.velocity.z += (tangent.z * speed + correctionZ - vehicle.body.velocity.z) * response
        vehicle.yaw = Math.atan2(-tangent.z, tangent.x)
        vehicle.body.quaternion.setFromAxisAngle(PHYSICS_UP, vehicle.yaw)
        vehicle.body.aabbNeedsUpdate = true
      }

      physicsAccumulator += delta
      if (physicsWorld && physicsAccumulator > 0) {
        physicsWorld.step(PHYSICS_STEP, physicsAccumulator, 4)
        physicsAccumulator = 0
      }

      for (const vehicle of trafficVehiclesRef.current) {
        vehicle.object.position.set(
          vehicle.body.position.x,
          vehicle.body.position.y - TRAFFIC_CAR_COLLIDER.y,
          vehicle.body.position.z,
        )
        vehicle.object.rotation.y = vehicle.yaw
      }

      activeComposer?.render(delta)
      frameId = window.requestAnimationFrame(animate)
    }

    frameId = window.requestAnimationFrame(animate)
    return () => window.cancelAnimationFrame(frameId)
  }, [routeCurve])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    for (const visual of roadVisualsRef.current) {
      scene.remove(visual.group)
      visual.group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of materials) material.dispose()
      })
    }
    roadVisualsRef.current = createRoadVisuals(scene, graph)
  }, [graph])

  useEffect(() => {
    const scene = sceneRef.current
    const world = physicsWorldRef.current
    if (!scene || !world) return

    for (const vehicle of trafficVehiclesRef.current) {
      scene.remove(vehicle.object)
      world.removeBody(vehicle.body)
      disposeObjectResources(vehicle.object)
    }
    trafficVehiclesRef.current = createTrafficVehicles(graph, world)
    for (const vehicle of trafficVehiclesRef.current) scene.add(vehicle.object)

    return () => {
      for (const vehicle of trafficVehiclesRef.current) {
        scene.remove(vehicle.object)
        world.removeBody(vehicle.body)
        disposeObjectResources(vehicle.object)
      }
      trafficVehiclesRef.current = []
    }
  }, [graph])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    const routeKeys = new Set<string>()
    for (const edge of edges) {
      routeKeys.add(`${edge.from}|${edge.to}`)
      routeKeys.add(`${edge.to}|${edge.from}`)
    }
    const alternativeKeys = new Set<string>()
    for (const edge of altEdges) {
      alternativeKeys.add(`${edge.from}|${edge.to}`)
      alternativeKeys.add(`${edge.to}|${edge.from}`)
    }

    for (const visual of roadVisualsRef.current) {
      const road = visual.road
      const key = `${road.from}|${road.to}`
      const onRoute = routeKeys.has(key)
      const onAlternative = alternativeKeys.has(key) && !onRoute
      const color = selectedRoadId === road.id
        ? 0xf6fbff
        : onRoute
          ? (emergencyMode ? 0xff315f : 0x10e4fa)
          : onAlternative
            ? 0x4caeff
            : TRAFFIC_COLORS[road.trafficLevel]
      styleRoadVisual(visual, color, onRoute || onAlternative || selectedRoadId === road.id ? 1.15 : 0.28)
    }

    const car = carRef.current
    if (car) {
      car.visible = path.length > 1
      const bodyMaterial = bodyMaterialRef.current
      if (bodyMaterial) {
        bodyMaterial.color.setHex(emergencyMode ? 0xe52b50 : 0x12b8cf)
        bodyMaterial.emissive.setHex(emergencyMode ? 0x5b0d1e : 0x06404a)
      }
      if (beaconRef.current) beaconRef.current.visible = emergencyMode
    }
  }, [graph.roads, path, edges, altEdges, selectedRoadId, emergencyMode])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    if (routeMeshRef.current) {
      const routeMesh = routeMeshRef.current
      scene.remove(routeMesh)
      routeMesh.geometry.dispose()
      for (const material of Array.isArray(routeMesh.material) ? routeMesh.material : [routeMesh.material]) {
        material.dispose()
      }
      routeMeshRef.current = null
    }
    if (altRouteMeshRef.current) {
      const altRouteMesh = altRouteMeshRef.current
      scene.remove(altRouteMesh)
      altRouteMesh.geometry.dispose()
      for (const material of Array.isArray(altRouteMesh.material) ? altRouteMesh.material : [altRouteMesh.material]) {
        material.dispose()
      }
      altRouteMeshRef.current = null
    }

    const curve = routeCurve
    progressRef.current = 0
    previousProgressRef.current = 0
    if (curve) {
      const route = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.max(48, path.length * 28), 0.095, 8, false),
        new THREE.MeshStandardMaterial({
          color: 0x00e9ff,
          emissive: 0x00d7f0,
          emissiveIntensity: 1.8,
          roughness: 0.24,
          metalness: 0.1,
        }),
      )
      route.position.y = 0.18
      routeMeshRef.current = route
      scene.add(route)
    }

    const alternative = alternativeCurve
    if (alternative) {
      const route = new THREE.Mesh(
        new THREE.TubeGeometry(alternative, Math.max(40, altPath.length * 22), 0.05, 6, false),
        new THREE.MeshStandardMaterial({
          color: 0x4caeff,
          emissive: 0x2588ff,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.58,
        }),
      )
      route.position.y = 0.16
      altRouteMeshRef.current = route
      scene.add(route)
    }
  }, [routeCurve, alternativeCurve, path.length, altPath.length])

  useEffect(() => {
    const material = routeMeshRef.current?.material
    if (!(material instanceof THREE.MeshStandardMaterial)) return
    material.color.setHex(emergencyMode ? 0xff315f : 0x00e9ff)
    material.emissive.setHex(emergencyMode ? 0xff174e : 0x00d7f0)
  }, [emergencyMode, routeCurve])

  const handleCanvasClick = useCallback((event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    pointerRef.current.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )

    const camera = cameraRef.current
    if (!camera) return
    const raycaster = raycasterRef.current
    raycaster.setFromCamera(pointerRef.current, camera)
    const intersections = raycaster.intersectObjects(roadVisualsRef.current.map(visual => visual.hitArea), false)
    const road = intersections[0]?.object.userData.road as Road | undefined
    if (road) {
      event.stopPropagation()
      callbackRef.current.onRoadClick(road, event)
      return
    }
    callbackRef.current.onSVGClick()
  }, [])

  return (
    <div className="three-city-world" aria-label="Third-person 3D city map">
      <canvas ref={canvasRef} className="three-city-canvas" onClick={handleCanvasClick} />
    </div>
  )
}
