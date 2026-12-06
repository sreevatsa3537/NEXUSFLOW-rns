import { useCallback, useEffect, useRef } from 'react'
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

interface BuildingBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  maxY: number
}

interface TrafficVehicle {
  object: THREE.Group
  body: CANNON.Body
  roadId: string
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  curve: THREE.Curve<THREE.Vector3>
  curveLength: number
  phase: number
  baseSpeed: number
  currentSpeed: number
  direction: 1 | -1
  laneOffset: number
  currentLaneOffset: number
  yaw: number
  waitingToRespawn: boolean
  stuckTimer: number
}

interface PullOverBay {
  center: THREE.Vector3
  tangent: THREE.Vector3
  right: THREE.Vector3
  yaw: number
  side: 1 | -1
  lateralOffset: number
}

interface RouteData {
  curve: THREE.CatmullRomCurve3
  totalLength: number
  pullOverBay: PullOverBay
  roadDirections: Map<string, 1 | -1>
}

const WORLD_SCALE = 0.55
const ROAD_WIDTH = 3.2
const MAIN_LANE_OFFSET = 0.82
const NPC_LANE_OFFSET = 0.82
const ROAD_SURFACE_Y = 0.035
const MAIN_CAR_SCALE = 0.62
const MAIN_CAR_COLLIDER = new CANNON.Vec3(0.84, 0.25, 0.44)
const TRAFFIC_CAR_COLLIDER = new CANNON.Vec3(0.52, 0.22, 0.28)
const PHYSICS_UP = new CANNON.Vec3(0, 1, 0)
const PHYSICS_STEP = 1 / 60
const CAMERA_BUILDING_MARGIN = 0.9
const PULL_OVER_LATERAL = ROAD_WIDTH / 2 + 0.95

const BUILDING_LOTS = [
  { x: 8, y: 29, w: 6, d: 5, floors: 15 },
  { x: 89, y: 24, w: 6, d: 5, floors: 19 },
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
  { x: 73, y: 36, w: 5, d: 5, floors: 10 },
  { x: 7, y: 72, w: 6, d: 5, floors: 11 },
  { x: 38, y: 91, w: 6, d: 5, floors: 9 },
  { x: 70, y: 91, w: 7, d: 5, floors: 14 },
  { x: 95, y: 64, w: 5, d: 6, floors: 8 },
  { x: 4, y: 12, w: 4, d: 5, floors: 7 },
  { x: 96, y: 90, w: 5, d: 4, floors: 10 },
  { x: 31, y: 6, w: 5, d: 4, floors: 9 },
  { x: 63, y: 57, w: 5, d: 5, floors: 8 },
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

function sampleRoadCurves(
  intersections: ReadonlyMap<string, Intersection>,
  roads: Road[],
): Array<{ roadId: string; points: THREE.Vector3[] }> {
  return roads.flatMap(road => {
    const from = toWorldPosition(intersections, road.from)
    const to = toWorldPosition(intersections, road.to)
    if (!from || !to) return []
    const curve = makeRoadCurve(from, to, road.id)
    const samples = Math.max(12, Math.ceil(curve.getLength() * 1.5))
    const points: THREE.Vector3[] = []
    for (let i = 0; i <= samples; i++) {
      points.push(curve.getPointAt(i / samples))
    }
    return [{ roadId: road.id, points }]
  })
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

  return { car, bodyMaterial, tailLightMaterial, beacon, wheelGroups, frontWheelGroups, motionBlurGroups }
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

function addCityBuildings(
  scene: THREE.Scene,
  roadSamples: Array<{ roadId: string; points: THREE.Vector3[] }>,
): BuildingBounds[] {
  const boundsList: BuildingBounds[] = []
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
  const roadClearance = ROAD_WIDTH / 2 + 0.55

  const overlapsAnyRoad = (cx: number, cz: number, halfW: number, halfD: number): THREE.Vector3 | null => {
    for (const road of roadSamples) {
      for (const pt of road.points) {
        const dx = Math.max(Math.abs(pt.x - cx) - halfW, 0)
        const dz = Math.max(Math.abs(pt.z - cz) - halfD, 0)
        if (dx * dx + dz * dz < roadClearance * roadClearance) {
          return pt
        }
      }
    }
    return null
  }

  BUILDING_LOTS.forEach((lot, index) => {
    const width = lot.w * WORLD_SCALE
    const depth = lot.d * WORLD_SCALE
    const height = lot.floors * 0.55
    const podiumHalfW = (width + 0.48) / 2
    const podiumHalfD = (depth + 0.48) / 2
    let x = (lot.x - 50) * WORLD_SCALE
    let z = (lot.y - 50) * WORLD_SCALE

    for (let attempt = 0; attempt < 5; attempt++) {
      const hitPoint = overlapsAnyRoad(x, z, podiumHalfW, podiumHalfD)
      if (!hitPoint) break
      const pushX = x - hitPoint.x
      const pushZ = z - hitPoint.z
      const len = Math.hypot(pushX, pushZ) || 1
      x += (pushX / len) * 0.9
      z += (pushZ / len) * 0.9
    }
    if (overlapsAnyRoad(x, z, podiumHalfW, podiumHalfD)) return

    boundsList.push({
      minX: x - podiumHalfW - CAMERA_BUILDING_MARGIN,
      maxX: x + podiumHalfW + CAMERA_BUILDING_MARGIN,
      minZ: z - podiumHalfD - CAMERA_BUILDING_MARGIN,
      maxZ: z + podiumHalfD + CAMERA_BUILDING_MARGIN,
      maxY: height + 1.45,
    })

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

  if (floorBands.length > 0) {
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
  }

  if (windowPlacements.length > 0) {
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

  return boundsList
}

function addStreetTrees(
  scene: THREE.Scene,
  roadSamples: Array<{ roadId: string; points: THREE.Vector3[] }>,
  buildings: BuildingBounds[],
) {
  const treeSpots: Array<{ x: number; z: number }> = []
  const roadMarginSq = (ROAD_WIDTH * 0.5 + 1.45) ** 2

  for (let x = -26; x <= 26; x += 4.5) {
    for (let z = -26; z <= 26; z += 4.5) {
      const nearRoad = roadSamples.some(road =>
        road.points.some(pt => {
          const dx = x - pt.x
          const dz = z - pt.z
          return dx * dx + dz * dz < roadMarginSq
        }),
      )
      const inBuildingLot = buildings.some(box =>
        x > box.minX - 0.5 && x < box.maxX + 0.5 && z > box.minZ - 0.5 && z < box.maxZ + 0.5,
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
    color: 0x1f2833,
    roughness: 0.9,
    metalness: 0.08,
    side: THREE.DoubleSide,
  })
  const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0xa2b4c0, roughness: 0.72, metalness: 0.18 })
  const dividerMaterial = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x1e293b,
    emissiveIntensity: 0.35,
    roughness: 0.6,
  })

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
    body.receiveShadow = true
    group.add(body)

    for (const side of [-1, 1]) {
      const curbCurve = offsetRoadCurve(curve, side * (ROAD_WIDTH / 2 - 0.06), 0.085, segments)
      const edge = new THREE.Mesh(
        new THREE.TubeGeometry(curbCurve, segments, 0.048, 6, false),
        edgeMaterial,
      )
      group.add(edge)
    }

    // Center lane separator rail clearly dividing Express Lane and NPC Traffic Lane
    const dividerCurve = offsetRoadCurve(curve, 0, ROAD_SURFACE_Y + 0.025, segments)
    const divider = new THREE.Mesh(
      new THREE.TubeGeometry(dividerCurve, segments, 0.032, 6, false),
      dividerMaterial,
    )
    group.add(divider)

    const flowLine = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segments, 0.032, 6, false),
      new THREE.MeshStandardMaterial({
        color: TRAFFIC_COLORS[road.trafficLevel],
        emissive: TRAFFIC_COLORS[road.trafficLevel],
        emissiveIntensity: 0.32,
      }),
    )
    flowLine.position.y = 0.03
    group.add(flowLine)

    const hitArea = new THREE.Mesh(
      createRibbonGeometry(curve, ROAD_WIDTH * 1.3, segments),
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

function createPullOverBayMesh(bay: PullOverBay, emergencyMode: boolean): THREE.Group {
  const group = new THREE.Group()
  const accentColor = emergencyMode ? 0xff315f : 0x00e9ff

  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.035, 1.9),
    new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.88, metalness: 0.1 }),
  )
  asphalt.position.set(0, ROAD_SURFACE_Y - 0.005, 0)
  asphalt.receiveShadow = true
  group.add(asphalt)

  const lineMaterial = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.3,
    roughness: 0.3,
  })
  const outerSide = bay.side

  const outerLine = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.025, 0.07), lineMaterial)
  outerLine.position.set(0, ROAD_SURFACE_Y + 0.02, outerSide * 0.84)
  group.add(outerLine)

  for (const endX of [-1.7, 1.7]) {
    const endBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 1.7), lineMaterial)
    endBar.position.set(endX, ROAD_SURFACE_Y + 0.02, 0)
    group.add(endBar)
  }

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.9, 10),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.3 }),
  )
  post.position.set(1.55, 0.45, outerSide * 0.98)
  post.castShadow = true
  group.add(post)

  const beaconCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.22, 0.1),
    lineMaterial,
  )
  beaconCap.position.set(1.55, 0.95, outerSide * 0.98)
  group.add(beaconCap)

  group.position.set(bay.center.x, 0, bay.center.z)
  group.rotation.y = bay.yaw
  return group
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
  solver.iterations = 8
  world.solver = solver
  world.defaultContactMaterial.friction = 0.04
  world.defaultContactMaterial.restitution = 0
  return world
}

function createKinematicVehicleBody(
  world: CANNON.World,
  position: THREE.Vector3,
  halfExtents: CANNON.Vec3,
  yaw: number,
) {
  const body = new CANNON.Body({
    mass: 0,
    type: CANNON.Body.KINEMATIC,
    position: new CANNON.Vec3(position.x, position.y, position.z),
  })
  body.addShape(new CANNON.Box(halfExtents))
  body.fixedRotation = true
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
  return createKinematicVehicleBody(world, position, MAIN_CAR_COLLIDER, yaw)
}

function getTrafficPose(
  curve: THREE.Curve<THREE.Vector3>,
  phase: number,
  direction: 1 | -1,
  laneOffset: number,
) {
  const progress = direction === 1 ? phase : 1 - phase
  const position = curve.getPointAt(THREE.MathUtils.clamp(progress, 0.001, 0.999))
  const tangent = curve.getTangentAt(THREE.MathUtils.clamp(progress, 0.001, 0.999)).multiplyScalar(direction)
  tangent.y = 0
  if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0)
  else tangent.normalize()
  position.x += -tangent.z * laneOffset
  position.z += tangent.x * laneOffset
  position.y = ROAD_SURFACE_Y + TRAFFIC_CAR_COLLIDER.y
  const yaw = Math.atan2(-tangent.z, tangent.x)
  return { position, tangent, yaw }
}

function createTrafficVehicles(
  graph: Graph,
  world: CANNON.World,
  routeRoadDirections: ReadonlyMap<string, 1 | -1>,
): TrafficVehicle[] {
  return graph.roads
    .filter(road => road.trafficLevel !== 'closed')
    .filter((_, index) => index % 2 === 0)
    .slice(0, 9)
    .flatMap((road, index) => {
      const from = toWorldPosition(graph.intersections, road.from)
      const to = toWorldPosition(graph.intersections, road.to)
      if (!from || !to) return []

      // Dedicated lane separation: on any route road, NPCs strictly travel in the opposite lane
      const routeDir = routeRoadDirections.get(road.id)
      const direction: 1 | -1 = routeDir ? (routeDir === 1 ? -1 : 1) : (index % 2 === 0 ? 1 : -1)
      const curve = makeRoadCurve(from, to, road.id)
      const curveLength = Math.max(1, curve.getLength())
      const phase = 0.18 + ((index * 0.23) % 0.62)
      const laneOffset = NPC_LANE_OFFSET
      const { position, yaw } = getTrafficPose(curve, phase, direction, laneOffset)
      const body = createKinematicVehicleBody(world, position, TRAFFIC_CAR_COLLIDER, yaw)
      const object = createTrafficCar(index)
      object.position.set(position.x, ROAD_SURFACE_Y, position.z)
      object.rotation.y = yaw
      const baseSpeed = 0.072 + (index % 3) * 0.015
      return [{
        object,
        body,
        roadId: road.id,
        fromPos: from.clone(),
        toPos: to.clone(),
        curve,
        curveLength,
        phase,
        baseSpeed,
        currentSpeed: baseSpeed,
        direction,
        laneOffset,
        currentLaneOffset: laneOffset,
        yaw,
        waitingToRespawn: false,
        stuckTimer: 0,
      }]
    })
}

function alignTrafficToDedicatedLanes(
  vehicles: TrafficVehicle[],
  routeRoadDirections: ReadonlyMap<string, 1 | -1>,
) {
  for (const vehicle of vehicles) {
    const routeDir = routeRoadDirections.get(vehicle.roadId)
    if (!routeDir) continue
    const requiredNpcDir: 1 | -1 = routeDir === 1 ? -1 : 1
    if (vehicle.direction !== requiredNpcDir) {
      vehicle.direction = requiredNpcDir
      vehicle.phase = THREE.MathUtils.clamp(1 - vehicle.phase, 0.16, 0.8)
      vehicle.currentLaneOffset = vehicle.laneOffset
      vehicle.currentSpeed = vehicle.baseSpeed
      vehicle.stuckTimer = 0
      vehicle.waitingToRespawn = false
      const pose = getTrafficPose(vehicle.curve, vehicle.phase, vehicle.direction, vehicle.laneOffset)
      vehicle.body.position.set(pose.position.x, pose.position.y, pose.position.z)
      vehicle.body.quaternion.setFromAxisAngle(PHYSICS_UP, pose.yaw)
      vehicle.object.position.set(pose.position.x, ROAD_SURFACE_Y, pose.position.z)
      vehicle.object.rotation.y = pose.yaw
      vehicle.object.visible = true
      vehicle.yaw = pose.yaw
    }
  }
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

function findRoadBetween(graph: Graph, edges: Road[], index: number, fromId: string, toId: string): Road | null {
  const edge = edges[index]
  if (edge && ((edge.from === fromId && edge.to === toId) || (edge.from === toId && edge.to === fromId))) {
    return edge
  }
  return graph.roads.find(
    road => (road.from === fromId && road.to === toId) || (road.from === toId && road.to === fromId),
  ) ?? null
}

function makeAlternativeCurve(graph: Graph, altPath: string[], altEdges: Road[]): THREE.CatmullRomCurve3 | null {
  if (altPath.length < 2) return null
  const points: THREE.Vector3[] = []
  for (let i = 0; i < altPath.length - 1; i++) {
    const fromId = altPath[i]
    const toId = altPath[i + 1]
    const road = findRoadBetween(graph, altEdges, i, fromId, toId)
    const pFrom = toWorldPosition(graph.intersections, road ? road.from : fromId)
    const pTo = toWorldPosition(graph.intersections, road ? road.to : toId)
    if (!pFrom || !pTo) continue
    if (!road) {
      points.push(pFrom, pTo)
      continue
    }
    const curve = makeRoadCurve(pFrom, pTo, road.id)
    const isForward = road.from === fromId
    const steps = 6
    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const t = s / steps
      const u = isForward ? t : 1 - t
      const pt = curve.getPointAt(u)
      pt.y = 0.08
      points.push(pt)
    }
  }
  if (points.length < 2) return null
  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}

function buildRouteData(
  graph: Graph,
  path: string[],
  edges: Road[],
  buildings: BuildingBounds[],
  roadSamples: Array<{ roadId: string; points: THREE.Vector3[] }>,
): RouteData | null {
  if (path.length < 2) return null

  interface RouteSegment {
    road: Road
    curve: THREE.QuadraticBezierCurve3
    isForward: boolean
    length: number
  }

  const segments: RouteSegment[] = []
  const roadDirections = new Map<string, 1 | -1>()

  for (let i = 0; i < path.length - 1; i++) {
    const fromId = path[i]
    const toId = path[i + 1]
    const road = findRoadBetween(graph, edges, i, fromId, toId)
    if (!road) continue
    const pFrom = toWorldPosition(graph.intersections, road.from)
    const pTo = toWorldPosition(graph.intersections, road.to)
    if (!pFrom || !pTo) continue
    const curve = makeRoadCurve(pFrom, pTo, road.id)
    const isForward = road.from === fromId
    roadDirections.set(road.id, isForward ? 1 : -1)
    segments.push({
      road,
      curve,
      isForward,
      length: Math.max(1, curve.getLength()),
    })
  }

  if (segments.length === 0) return null

  const sampleSeg = (seg: RouteSegment, s: number) => {
    const clamped = THREE.MathUtils.clamp(s, 0.001, 0.999)
    const u = seg.isForward ? clamped : 1 - clamped
    const point = seg.curve.getPointAt(u)
    const tangent = seg.curve.getTangentAt(u).multiplyScalar(seg.isForward ? 1 : -1)
    tangent.y = 0
    if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0)
    else tangent.normalize()
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x)
    return { point, tangent, right }
  }

  // Always prefer pulling off to the RIGHT (outer side of the Main Car's own Express Lane)
  // so the Main Car never crosses the center divider or NPC lane.
  const lastSeg = segments[segments.length - 1]
  const bayBackDist = Math.min(2.6, lastSeg.length * 0.34)
  const baseBayS = THREE.MathUtils.clamp(1 - bayBackDist / lastSeg.length, 0.52, 0.84)
  const candidates: Array<{ s: number; side: 1 | -1; offset: number }> = [
    { s: baseBayS, side: 1, offset: PULL_OVER_LATERAL },
    { s: Math.max(0.42, baseBayS - 0.12), side: 1, offset: PULL_OVER_LATERAL },
    { s: Math.min(0.87, baseBayS + 0.06), side: 1, offset: PULL_OVER_LATERAL },
    { s: Math.max(0.36, baseBayS - 0.22), side: 1, offset: PULL_OVER_LATERAL },
    { s: baseBayS, side: 1, offset: ROAD_WIDTH / 2 + 0.76 },
    { s: Math.max(0.42, baseBayS - 0.12), side: 1, offset: ROAD_WIDTH / 2 + 0.76 },
    { s: baseBayS, side: 1, offset: ROAD_WIDTH / 2 + 0.65 },
  ]

  const isBayClear = (center: THREE.Vector3, ignoreRoadId: string): boolean => {
    for (const box of buildings) {
      if (
        center.x > box.minX - 0.5
        && center.x < box.maxX + 0.5
        && center.z > box.minZ - 0.5
        && center.z < box.maxZ + 0.5
      ) {
        return false
      }
    }
    const minOtherRoadDistSq = (ROAD_WIDTH / 2 + 0.7) ** 2
    for (const road of roadSamples) {
      if (road.roadId === ignoreRoadId) continue
      for (const pt of road.points) {
        const dx = center.x - pt.x
        const dz = center.z - pt.z
        if (dx * dx + dz * dz < minOtherRoadDistSq) return false
      }
    }
    return true
  }

  let chosenCandidate = candidates[candidates.length - 1]
  let chosenSample = sampleSeg(lastSeg, chosenCandidate.s)
  let chosenCenter = chosenSample.point.clone().addScaledVector(chosenSample.right, chosenCandidate.side * chosenCandidate.offset)

  for (const candidate of candidates) {
    const sample = sampleSeg(lastSeg, candidate.s)
    const center = sample.point.clone().addScaledVector(sample.right, candidate.side * candidate.offset)
    if (isBayClear(center, lastSeg.road.id)) {
      chosenCandidate = candidate
      chosenSample = sample
      chosenCenter = center
      break
    }
  }

  chosenCenter.y = ROAD_SURFACE_Y
  const pullOverBay: PullOverBay = {
    center: chosenCenter,
    tangent: chosenSample.tangent.clone(),
    right: chosenSample.right.clone(),
    yaw: Math.atan2(-chosenSample.tangent.z, chosenSample.tangent.x),
    side: chosenCandidate.side,
    lateralOffset: chosenCandidate.offset,
  }

  const rawPoints: THREE.Vector3[] = []
  const pushPoint = (pt: THREE.Vector3) => {
    const clean = new THREE.Vector3(pt.x, ROAD_SURFACE_Y, pt.z)
    if (rawPoints.length === 0 || rawPoints[rawPoints.length - 1].distanceTo(clean) > 0.18) {
      rawPoints.push(clean)
    }
  }

  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i]
    const startS = i === 0 ? 0.04 : 0.1
    const endS = 0.9
    const steps = 6
    for (let k = 0; k <= steps; k++) {
      const s = THREE.MathUtils.lerp(startS, endS, k / steps)
      const { point, right } = sampleSeg(seg, s)
      pushPoint(point.addScaledVector(right, MAIN_LANE_OFFSET))
    }
  }

  const lastStartS = segments.length === 1 ? 0.04 : 0.1
  const pullSpanS = Math.min(0.45, 3.8 / lastSeg.length)
  const sPullStart = Math.max(lastStartS + 0.04, chosenCandidate.s - pullSpanS)
  const straightenSpanS = Math.min(0.08, 0.55 / lastSeg.length)
  const sBayEntry = Math.max(sPullStart + 0.04, chosenCandidate.s - straightenSpanS)

  if (sPullStart > lastStartS + 0.03) {
    const laneSteps = 4
    for (let k = 0; k <= laneSteps; k++) {
      const s = THREE.MathUtils.lerp(lastStartS, sPullStart, k / laneSteps)
      const { point, right } = sampleSeg(lastSeg, s)
      pushPoint(point.addScaledVector(right, MAIN_LANE_OFFSET))
    }
  }

  const pullSteps = 6
  const targetSignedOffset = chosenCandidate.side * chosenCandidate.offset
  for (let k = 1; k <= pullSteps; k++) {
    const alpha = k / pullSteps
    const smooth = alpha * alpha * (3 - 2 * alpha)
    const s = THREE.MathUtils.lerp(sPullStart, sBayEntry, alpha)
    const { point, right } = sampleSeg(lastSeg, s)
    const lateral = THREE.MathUtils.lerp(MAIN_LANE_OFFSET, targetSignedOffset, smooth)
    pushPoint(point.addScaledVector(right, lateral))
  }

  pushPoint(pullOverBay.center)

  if (rawPoints.length < 2) return null
  const curve = new THREE.CatmullRomCurve3(rawPoints, false, 'centripetal')
  return {
    curve,
    totalLength: Math.max(1, curve.getLength()),
    pullOverBay,
    roadDirections,
  }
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

function intersectSegmentAABB(
  start: THREE.Vector3,
  end: THREE.Vector3,
  box: BuildingBounds,
): number | null {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const dz = end.z - start.z

  let tMin = 0
  let tMax = 1

  const checkAxis = (p: number, d: number, minB: number, maxB: number): boolean => {
    if (Math.abs(d) < 1e-6) {
      return p >= minB && p <= maxB
    }
    let t1 = (minB - p) / d
    let t2 = (maxB - p) / d
    if (t1 > t2) {
      const temp = t1
      t1 = t2
      t2 = temp
    }
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    return tMin <= tMax
  }

  if (!checkAxis(start.x, dx, box.minX, box.maxX)) return null
  if (!checkAxis(start.y, dy, 0, box.maxY)) return null
  if (!checkAxis(start.z, dz, box.minZ, box.maxZ)) return null

  return tMin
}

function findContainingBuilding(point: THREE.Vector3, buildings: BuildingBounds[]): BuildingBounds | null {
  for (const box of buildings) {
    if (
      point.x >= box.minX
      && point.x <= box.maxX
      && point.z >= box.minZ
      && point.z <= box.maxZ
      && point.y <= box.maxY
    ) {
      return box
    }
  }
  return null
}

function findFirstSegmentBuildingHit(
  start: THREE.Vector3,
  end: THREE.Vector3,
  buildings: BuildingBounds[],
): { t: number; box: BuildingBounds } | null {
  let bestT = Infinity
  let bestBox: BuildingBounds | null = null
  for (const box of buildings) {
    const t = intersectSegmentAABB(start, end, box)
    if (t !== null && t < bestT) {
      bestT = t
      bestBox = box
    }
  }
  return bestBox ? { t: bestT, box: bestBox } : null
}

function resolveDroneCameraPosition(
  anchor: THREE.Vector3,
  desired: THREE.Vector3,
  buildings: BuildingBounds[],
  out: THREE.Vector3,
  scratch: THREE.Vector3,
): THREE.Vector3 {
  out.copy(desired)
  out.y = Math.max(out.y, 1.8)

  const initialHit = findFirstSegmentBuildingHit(anchor, out, buildings)
  const insideBox = findContainingBuilding(out, buildings)
  if (!initialHit && !insideBox) return out

  if (initialHit && initialHit.t > 0.42) {
    const safeT = Math.max(0.38, initialHit.t - 0.08)
    scratch.lerpVectors(anchor, desired, safeT)
    scratch.y = Math.max(desired.y + (1 - safeT) * 2.4, 2.2)
    if (!findContainingBuilding(scratch, buildings) && !findFirstSegmentBuildingHit(anchor, scratch, buildings)) {
      out.copy(scratch)
      return out
    }
  }

  let climbY = Math.max(
    desired.y,
    (insideBox?.maxY ?? 0) + 1.2,
    (initialHit?.box.maxY ?? 0) + 1.2,
  )
  scratch.lerpVectors(anchor, desired, 0.78)
  scratch.y = climbY

  for (let pass = 0; pass < 4; pass++) {
    const hit = findFirstSegmentBuildingHit(anchor, scratch, buildings)
    const inBox = findContainingBuilding(scratch, buildings)
    if (!hit && !inBox) break
    climbY = Math.max(climbY, (hit?.box.maxY ?? 0) + 1.2, (inBox?.maxY ?? 0) + 1.2)
    scratch.y = climbY
  }

  out.copy(scratch)
  return out
}

function enforceCameraOutsideBuildings(
  anchor: THREE.Vector3,
  cameraPos: THREE.Vector3,
  buildings: BuildingBounds[],
): void {
  cameraPos.y = Math.max(cameraPos.y, 1.6)

  for (let pass = 0; pass < 4; pass++) {
    const inside = findContainingBuilding(cameraPos, buildings)
    if (inside) {
      const distLeft = cameraPos.x - inside.minX
      const distRight = inside.maxX - cameraPos.x
      const distFront = cameraPos.z - inside.minZ
      const distBack = inside.maxZ - cameraPos.z
      const distTop = inside.maxY - cameraPos.y + 0.35

      const minHoriz = Math.min(distLeft, distRight, distFront, distBack)
      if (distTop <= minHoriz * 1.35 || cameraPos.y > inside.maxY * 0.6) {
        cameraPos.y = inside.maxY + 0.35
      } else if (minHoriz === distLeft) {
        cameraPos.x = inside.minX - 0.1
      } else if (minHoriz === distRight) {
        cameraPos.x = inside.maxX + 0.1
      } else if (minHoriz === distFront) {
        cameraPos.z = inside.minZ - 0.1
      } else {
        cameraPos.z = inside.maxZ + 0.1
      }
      continue
    }

    const hit = findFirstSegmentBuildingHit(anchor, cameraPos, buildings)
    if (!hit) break
    if (hit.t > 0.45) {
      const safeT = Math.max(0.4, hit.t - 0.06)
      cameraPos.lerpVectors(anchor, cameraPos, safeT)
      cameraPos.y = Math.max(cameraPos.y, 2.0)
    } else {
      cameraPos.y = Math.max(cameraPos.y, hit.box.maxY + 0.6)
    }
  }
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
  const tailLightMaterialRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const beaconRef = useRef<THREE.Mesh | null>(null)
  const wheelGroupsRef = useRef<THREE.Group[]>([])
  const frontWheelGroupsRef = useRef<THREE.Group[]>([])
  const motionBlurGroupsRef = useRef<THREE.Group[]>([])
  const roadVisualsRef = useRef<RoadVisual[]>([])
  const trafficVehiclesRef = useRef<TrafficVehicle[]>([])
  const buildingBoundsRef = useRef<BuildingBounds[]>([])
  const roadSamplesRef = useRef<Array<{ roadId: string; points: THREE.Vector3[] }>>([])
  const routeDataRef = useRef<RouteData | null>(null)
  const routeKeyRef = useRef<string>('')
  const routeMeshRef = useRef<THREE.Mesh | null>(null)
  const altRouteMeshRef = useRef<THREE.Mesh | null>(null)
  const pullOverBayMeshRef = useRef<THREE.Group | null>(null)
  const progressRef = useRef(0)
  const mainSpeedFactorRef = useRef(1)
  const previousVehiclePositionRef = useRef(new THREE.Vector3())
  const emergencyModeRef = useRef(emergencyMode)
  const raycasterRef = useRef(new THREE.Raycaster())
  const pointerRef = useRef(new THREE.Vector2())
  const callbackRef = useRef({ onRoadClick, onSVGClick })
  const intersections = graph.intersections
  const roadsRef = useRef(graph.roads)

  useEffect(() => {
    callbackRef.current = { onRoadClick, onSVGClick }
  }, [onRoadClick, onSVGClick])

  useEffect(() => {
    roadsRef.current = graph.roads
  }, [graph.roads])

  useEffect(() => {
    emergencyModeRef.current = emergencyMode
  }, [emergencyMode])

  // Effect 1: Build core 3D city scene, buildings, trees, and main car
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

    const junctionPadMaterial = new THREE.MeshStandardMaterial({
      color: 0x1f2833,
      roughness: 0.9,
      metalness: 0.08,
    })

    for (const node of intersections.values()) {
      const position = toWorldPosition(intersections, node.id)
      if (!position) continue

      const pad = new THREE.Mesh(new THREE.CircleGeometry(ROAD_WIDTH * 0.6, 24), junctionPadMaterial)
      pad.rotation.x = -Math.PI / 2
      pad.position.set(position.x, ROAD_SURFACE_Y + 0.003, position.z)
      pad.receiveShadow = true
      scene.add(pad)

      const isEmergencyNode = Boolean(node.isEmergency)
      const nodeColor = isEmergencyNode ? 0xff315f : 0x2d8194
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(isEmergencyNode ? 0.36 : 0.24, 18, 14),
        new THREE.MeshStandardMaterial({
          color: nodeColor,
          emissive: nodeColor,
          emissiveIntensity: isEmergencyNode ? 1.25 : 0.55,
          roughness: 0.28,
          metalness: 0.38,
        }),
      )
      marker.position.set(position.x, 0.28, position.z)
      marker.castShadow = true
      scene.add(marker)

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(isEmergencyNode ? 0.72 : 0.54, 0.032, 8, 36),
        new THREE.MeshStandardMaterial({ color: nodeColor, emissive: nodeColor, emissiveIntensity: 0.45 }),
      )
      ring.rotation.x = Math.PI / 2
      ring.position.set(position.x, 0.085, position.z)
      scene.add(ring)
    }

    const roadSamples = sampleRoadCurves(intersections, roadsRef.current)
    roadSamplesRef.current = roadSamples
    const buildingBounds = addCityBuildings(scene, roadSamples)
    buildingBoundsRef.current = buildingBounds
    addStreetTrees(scene, roadSamples, buildingBounds)

    const { car, bodyMaterial, tailLightMaterial, beacon, wheelGroups, frontWheelGroups, motionBlurGroups } = createCar()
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
    tailLightMaterialRef.current = tailLightMaterial
    beaconRef.current = beacon
    wheelGroupsRef.current = wheelGroups
    frontWheelGroupsRef.current = frontWheelGroups
    motionBlurGroupsRef.current = motionBlurGroups
    routeKeyRef.current = ''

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
      disposeObjectResources(scene)
      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
      composerRef.current = null
      blurPassRef.current = null
      physicsWorldRef.current = null
      mainVehicleBodyRef.current = null
      carRef.current = null
      routeMeshRef.current = null
      altRouteMeshRef.current = null
      pullOverBayMeshRef.current = null
      routeDataRef.current = null
      routeKeyRef.current = ''
      roadVisualsRef.current = []
      trafficVehiclesRef.current = []
      buildingBoundsRef.current = []
      roadSamplesRef.current = []
    }
  }, [intersections])

  // Effect 2: Build road visuals when graph changes
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    for (const visual of roadVisualsRef.current) {
      scene.remove(visual.group)
      disposeObjectResources(visual.group)
    }
    roadVisualsRef.current = createRoadVisuals(scene, graph)
    roadSamplesRef.current = sampleRoadCurves(graph.intersections, graph.roads)
  }, [graph])

  // Effect 3: Build NPC traffic vehicles in dedicated NPC lanes when graph changes
  useEffect(() => {
    const scene = sceneRef.current
    const world = physicsWorldRef.current
    if (!scene || !world) return

    for (const vehicle of trafficVehiclesRef.current) {
      scene.remove(vehicle.object)
      world.removeBody(vehicle.body)
      disposeObjectResources(vehicle.object)
    }
    const routeDirs = routeDataRef.current?.roadDirections ?? new Map<string, 1 | -1>()
    trafficVehiclesRef.current = createTrafficVehicles(graph, world, routeDirs)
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

  // Effect 4: Build dedicated Express Lane route, curbside pull-over bay, and keep NPCs in separate lane
  useEffect(() => {
    const scene = sceneRef.current
    const world = physicsWorldRef.current
    if (!scene || !world) return

    const nextRouteKey = path.join('|')
    const routeChanged = nextRouteKey !== routeKeyRef.current

    if (routeMeshRef.current) {
      scene.remove(routeMeshRef.current)
      disposeObjectResources(routeMeshRef.current)
      routeMeshRef.current = null
    }
    if (altRouteMeshRef.current) {
      scene.remove(altRouteMeshRef.current)
      disposeObjectResources(altRouteMeshRef.current)
      altRouteMeshRef.current = null
    }
    if (pullOverBayMeshRef.current) {
      scene.remove(pullOverBayMeshRef.current)
      disposeObjectResources(pullOverBayMeshRef.current)
      pullOverBayMeshRef.current = null
    }

    const routeData = buildRouteData(graph, path, edges, buildingBoundsRef.current, roadSamplesRef.current)
    routeDataRef.current = routeData

    if (routeData) {
      // Ensure every NPC car on any route road runs strictly in the separate opposite lane
      alignTrafficToDedicatedLanes(trafficVehiclesRef.current, routeData.roadDirections)
    }

    if (routeChanged) {
      routeKeyRef.current = nextRouteKey
      progressRef.current = 0
      mainSpeedFactorRef.current = 1
      if (mainVehicleBodyRef.current) {
        world.removeBody(mainVehicleBodyRef.current)
        mainVehicleBodyRef.current = null
      }
    }

    if (routeData) {
      if (!mainVehicleBodyRef.current) {
        const body = createMainVehicleBody(world, routeData.curve)
        mainVehicleBodyRef.current = body
        previousVehiclePositionRef.current.set(body.position.x, body.position.y, body.position.z)
      }

      const routeColor = emergencyModeRef.current ? 0xff315f : 0x00e9ff
      const routeEmissive = emergencyModeRef.current ? 0xff174e : 0x00d7f0
      const route = new THREE.Mesh(
        new THREE.TubeGeometry(routeData.curve, Math.max(64, path.length * 32), 0.085, 8, false),
        new THREE.MeshStandardMaterial({
          color: routeColor,
          emissive: routeEmissive,
          emissiveIntensity: 1.75,
          roughness: 0.24,
          metalness: 0.1,
        }),
      )
      route.position.y = 0.12
      routeMeshRef.current = route
      scene.add(route)

      const bayMesh = createPullOverBayMesh(routeData.pullOverBay, emergencyModeRef.current)
      pullOverBayMeshRef.current = bayMesh
      scene.add(bayMesh)
    } else if (mainVehicleBodyRef.current) {
      world.removeBody(mainVehicleBodyRef.current)
      mainVehicleBodyRef.current = null
    }

    const alternative = makeAlternativeCurve(graph, altPath, altEdges)
    if (alternative) {
      const altMesh = new THREE.Mesh(
        new THREE.TubeGeometry(alternative, Math.max(40, altPath.length * 22), 0.05, 6, false),
        new THREE.MeshStandardMaterial({
          color: 0x4caeff,
          emissive: 0x2588ff,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.58,
        }),
      )
      altMesh.position.y = 0.14
      altRouteMeshRef.current = altMesh
      scene.add(altMesh)
    }
  }, [graph, path, edges, altPath, altEdges])

  // Effect 5: Update road, route, and car colors on mode/selection changes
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

    const routeMaterial = routeMeshRef.current?.material
    if (routeMaterial instanceof THREE.MeshStandardMaterial) {
      routeMaterial.color.setHex(emergencyMode ? 0xff315f : 0x00e9ff)
      routeMaterial.emissive.setHex(emergencyMode ? 0xff174e : 0x00d7f0)
    }
  }, [graph.roads, path, edges, altEdges, selectedRoadId, emergencyMode])

  // Effect 6: Main animation loop — fast Express Lane driving, deadlock-free NPC lane AI, building-safe drone camera
  useEffect(() => {
    let frameId = 0
    let lastTime = 0
    const cameraTarget = new THREE.Vector3()
    const desiredPosition = new THREE.Vector3()
    const resolvedPosition = new THREE.Vector3()
    const cameraScratch = new THREE.Vector3()
    const cameraAnchor = new THREE.Vector3()
    const desiredLookAt = new THREE.Vector3()
    const mainDirection = new THREE.Vector3(1, 0, 0)
    const side = new THREE.Vector3()
    const nextDirection = new THREE.Vector3()
    const cameraDirection = new THREE.Vector3(1, 0, 0)
    const cameraHeight = new THREE.Vector3(0, 4.2, 0)
    const lookHeight = new THREE.Vector3(0, 0.85, 0)
    const mainPos = new THREE.Vector3()
    const trafficForward = new THREE.Vector3()
    const trafficRight = new THREE.Vector3()
    const otherForward = new THREE.Vector3()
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
      const routeData = routeDataRef.current
      const buildings = buildingBoundsRef.current
      const trafficVehicles = trafficVehiclesRef.current
      const isEmergency = emergencyModeRef.current

      let mainActiveOnRoad = false
      let mainParked = false

      if (routeData && carObject && activeCamera && activeComposer) {
        const { curve: routeCurve, totalLength } = routeData
        // Faster express speed (scales smoothly with VEHICLE_SPEED_MULTIPLIER = 2.25)
        const routeDuration = Math.max(7.2, totalLength * 0.36) / VEHICLE_SPEED_MULTIPLIER
        const currentProgress = progressRef.current

        // Main car has dedicated express-lane right-of-way: only slows smoothly for final bay entry
        let targetSpeedFactor = isEmergency ? 1.25 : 1.0
        const remainingDist = (1 - currentProgress) * totalLength
        if (currentProgress >= 0.999) {
          targetSpeedFactor = 0
        } else if (remainingDist < 4.0) {
          targetSpeedFactor = Math.min(targetSpeedFactor, THREE.MathUtils.clamp(remainingDist / 4.0, 0.22, 1))
        }

        const speedEaseRate = targetSpeedFactor < mainSpeedFactorRef.current ? 8.5 : 5.5
        mainSpeedFactorRef.current += (targetSpeedFactor - mainSpeedFactorRef.current) * (1 - Math.exp(-delta * speedEaseRate))

        if (progressRef.current < 1) {
          const step = (delta / routeDuration) * mainSpeedFactorRef.current
          progressRef.current = Math.min(1, progressRef.current + step)
        }

        const progress = progressRef.current
        mainParked = progress >= 0.999
        mainActiveOnRoad = !mainParked

        const position = mainParked ? routeData.pullOverBay.center : routeCurve.getPointAt(progress)
        if (mainParked) {
          mainDirection.copy(routeData.pullOverBay.tangent)
        } else {
          const tangent = routeCurve.getTangentAt(progress)
          mainDirection.set(tangent.x, 0, tangent.z)
          if (mainDirection.lengthSq() < 1e-6) mainDirection.set(1, 0, 0)
          else mainDirection.normalize()
        }

        const desiredYaw = mainParked
          ? routeData.pullOverBay.yaw
          : Math.atan2(-mainDirection.z, mainDirection.x)

        carObject.visible = true
        const mainBody = mainVehicleBodyRef.current
        if (mainBody) {
          const prevX = mainBody.position.x
          const prevZ = mainBody.position.z
          const nextY = ROAD_SURFACE_Y + MAIN_CAR_COLLIDER.y
          if (delta > 1e-5) {
            mainBody.velocity.set(
              (position.x - prevX) / delta,
              0,
              (position.z - prevZ) / delta,
            )
          } else {
            mainBody.velocity.set(0, 0, 0)
          }
          mainBody.position.set(position.x, nextY, position.z)
          mainBody.quaternion.setFromAxisAngle(PHYSICS_UP, desiredYaw)
          mainBody.aabbNeedsUpdate = true
        }

        carObject.position.set(position.x, ROAD_SURFACE_Y, position.z)
        carObject.rotation.y = desiredYaw
        mainPos.set(position.x, ROAD_SURFACE_Y, position.z)

        if (mainParked) {
          for (const wheel of frontWheelGroupsRef.current) {
            wheel.rotation.y += (0 - wheel.rotation.y) * (1 - Math.exp(-delta * 6))
          }
        } else {
          const nextTangent = routeCurve.getTangentAt(Math.min(1, progress + 0.035))
          nextDirection.set(nextTangent.x, 0, nextTangent.z).normalize()
          const nextYaw = Math.atan2(-nextDirection.z, nextDirection.x)
          const steeringDelta = Math.atan2(
            Math.sin(nextYaw - desiredYaw),
            Math.cos(nextYaw - desiredYaw),
          )
          const steeringAngle = THREE.MathUtils.clamp(steeringDelta * 1.8, -0.5, 0.5)
          for (const wheel of frontWheelGroupsRef.current) wheel.rotation.y = steeringAngle
        }

        const distanceTravelled = Math.hypot(
          position.x - previousVehiclePositionRef.current.x,
          position.z - previousVehiclePositionRef.current.z,
        )
        previousVehiclePositionRef.current.set(position.x, ROAD_SURFACE_Y, position.z)

        const wheelRotation = distanceTravelled / 0.36
        for (const wheel of wheelGroupsRef.current) wheel.rotation.z += wheelRotation

        const isMoving = distanceTravelled > 0.002 && !mainParked
        for (const motionBlurGroup of motionBlurGroupsRef.current) {
          motionBlurGroup.visible = isMoving
        }
        if (tailLightMaterialRef.current) {
          tailLightMaterialRef.current.emissiveIntensity = mainParked || mainSpeedFactorRef.current < 0.45 ? 3.4 : 1.8
        }

        if (!hasCameraDirection) {
          cameraDirection.copy(mainDirection)
          hasCameraDirection = true
        } else {
          cameraDirection.lerp(mainDirection, 1 - Math.exp(-delta * 2.6)).normalize()
        }

        side.set(-cameraDirection.z, 0, cameraDirection.x)
        cameraAnchor.set(mainPos.x, mainPos.y + 1.15, mainPos.z)

        if (mainParked) {
          desiredPosition
            .copy(mainPos)
            .addScaledVector(cameraDirection, -6.8)
            .addScaledVector(side, -routeData.pullOverBay.side * 2.4)
            .add(cameraHeight)
          desiredPosition.y += 0.9
          desiredLookAt.copy(mainPos).addScaledVector(cameraDirection, 1.2).add(lookHeight)
        } else {
          desiredPosition
            .copy(mainPos)
            .addScaledVector(cameraDirection, -8.2)
            .addScaledVector(side, 0.75)
            .add(cameraHeight)
          desiredLookAt.copy(mainPos).addScaledVector(cameraDirection, 7.8).add(lookHeight)
        }

        resolveDroneCameraPosition(cameraAnchor, desiredPosition, buildings, resolvedPosition, cameraScratch)

        const cameraEase = 1 - Math.exp(-delta * 3.0)
        activeCamera.position.lerp(resolvedPosition, cameraEase)
        enforceCameraOutsideBuildings(cameraAnchor, activeCamera.position, buildings)
        cameraTarget.lerp(desiredLookAt, cameraEase)
        activeCamera.lookAt(cameraTarget)

        if (activeBlurPass) {
          activeBlurPass.uniforms['uStrength'].value = isMoving ? 0.0026 : 0
        }
      } else if (activeCamera && activeComposer) {
        if (carRef.current) carRef.current.visible = false
        for (const motionBlurGroup of motionBlurGroupsRef.current) {
          motionBlurGroup.visible = false
        }
        desiredPosition.set(0, 24, 34)
        desiredLookAt.set(0, 0, 0)
        const cameraEase = 1 - Math.exp(-delta * 2.2)
        activeCamera.position.lerp(desiredPosition, cameraEase)
        cameraTarget.lerp(desiredLookAt, cameraEase)
        activeCamera.lookAt(cameraTarget)
        if (activeBlurPass) activeBlurPass.uniforms['uStrength'].value = 0
      }

      // Update NPC traffic in their dedicated separate lane (never blocking the Main Car)
      const routeRoadDirs = routeData?.roadDirections
      for (let i = 0; i < trafficVehicles.length; i++) {
        const vehicle = trafficVehicles[i]

        if (vehicle.waitingToRespawn) {
          const spawnPose = getTrafficPose(vehicle.curve, 0.1, vehicle.direction, vehicle.laneOffset)
          let clearToSpawn = true

          if (mainActiveOnRoad) {
            const dx = mainPos.x - spawnPose.position.x
            const dz = mainPos.z - spawnPose.position.z
            if (dx * dx + dz * dz < 20) clearToSpawn = false
          }

          if (clearToSpawn) {
            for (let j = 0; j < trafficVehicles.length; j++) {
              if (i === j || trafficVehicles[j].waitingToRespawn) continue
              const other = trafficVehicles[j]
              const dx = other.body.position.x - spawnPose.position.x
              const dz = other.body.position.z - spawnPose.position.z
              if (dx * dx + dz * dz < 14) {
                clearToSpawn = false
                break
              }
            }
          }

          if (clearToSpawn) {
            vehicle.phase = 0.1
            vehicle.currentSpeed = vehicle.baseSpeed * 0.7
            vehicle.currentLaneOffset = vehicle.laneOffset
            vehicle.waitingToRespawn = false
            vehicle.stuckTimer = 0
            vehicle.yaw = spawnPose.yaw
            vehicle.body.position.set(spawnPose.position.x, spawnPose.position.y, spawnPose.position.z)
            vehicle.body.velocity.set(0, 0, 0)
            vehicle.body.quaternion.setFromAxisAngle(PHYSICS_UP, spawnPose.yaw)
            vehicle.object.position.set(spawnPose.position.x, ROAD_SURFACE_Y, spawnPose.position.z)
            vehicle.object.rotation.y = spawnPose.yaw
            vehicle.object.visible = true
          }
          continue
        }

        const currentPose = getTrafficPose(vehicle.curve, vehicle.phase, vehicle.direction, vehicle.currentLaneOffset)
        trafficForward.copy(currentPose.tangent)
        trafficRight.set(-trafficForward.z, 0, trafficForward.x)

        let targetSpeed = vehicle.baseSpeed
        let targetLaneOffset = vehicle.laneOffset
        const isOnRouteRoad = Boolean(routeRoadDirs?.has(vehicle.roadId))

        // At crossing intersections, NPCs yield strictly BEFORE entering the junction (never inside it)
        if (mainActiveOnRoad) {
          const endJunction = vehicle.direction === 1 ? vehicle.toPos : vehicle.fromPos
          const mainDistToJunction = Math.hypot(mainPos.x - endJunction.x, mainPos.z - endJunction.z)
          const mainDistToNpc = Math.hypot(mainPos.x - currentPose.position.x, mainPos.z - currentPose.position.z)

          // Wait behind the stop line (phase 0.68..0.80) if main car is approaching this junction
          if (!isOnRouteRoad && vehicle.phase >= 0.66 && vehicle.phase <= 0.8 && mainDistToJunction < 7.8) {
            targetSpeed = 0
          } else if (!isOnRouteRoad && mainDistToNpc < 4.6) {
            const dx = mainPos.x - currentPose.position.x
            const dz = mainPos.z - currentPose.position.z
            const forwardProj = dx * trafficForward.x + dz * trafficForward.z
            const lateralProj = Math.abs(dx * trafficRight.x + dz * trafficRight.z)
            const headingDot = mainDirection.x * trafficForward.x + mainDirection.z * trafficForward.z
            // Only brake if main car is directly crossing in front of this NPC (and not behind it)
            if (forwardProj > 0.4 && forwardProj < 4.2 && lateralProj < 1.35 && Math.abs(headingDot) < 0.72) {
              targetSpeed = 0
            }
          }

          if (isEmergency && mainDistToNpc < 6.5) {
            targetLaneOffset = vehicle.laneOffset + 0.25
          }
        }

        // Safe spacing & deadlock-free yielding against other NPC cars
        for (let j = 0; j < trafficVehicles.length; j++) {
          if (i === j || trafficVehicles[j].waitingToRespawn) continue
          const other = trafficVehicles[j]
          const dx = other.body.position.x - currentPose.position.x
          const dz = other.body.position.z - currentPose.position.z
          const dist = Math.hypot(dx, dz)
          if (dist > 4.2) continue

          const forwardProj = dx * trafficForward.x + dz * trafficForward.z
          const lateralProj = Math.abs(dx * trafficRight.x + dz * trafficRight.z)
          otherForward.set(Math.cos(other.yaw), 0, -Math.sin(other.yaw))
          const headingDot = otherForward.x * trafficForward.x + otherForward.z * trafficForward.z

          if (forwardProj > 0 && forwardProj < 3.2 && lateralProj < 0.9 && headingDot > 0.45) {
            if (forwardProj < 1.9) {
              targetSpeed = 0
            } else {
              targetSpeed = Math.min(targetSpeed, other.currentSpeed)
            }
          } else if (dist < 3.2 && forwardProj > 0.2 && Math.abs(headingDot) < 0.65 && i > j) {
            targetSpeed = 0
          }
        }

        // Anti-deadlock failsafe: an NPC never freezes permanently
        if (targetSpeed < 0.005) {
          vehicle.stuckTimer += delta
          if (vehicle.stuckTimer > 1.6) {
            targetSpeed = vehicle.baseSpeed * 0.85
          }
        } else {
          vehicle.stuckTimer = Math.max(0, vehicle.stuckTimer - delta * 2)
        }

        const speedEase = targetSpeed < vehicle.currentSpeed ? 10.0 : 4.5
        vehicle.currentSpeed += (targetSpeed - vehicle.currentSpeed) * (1 - Math.exp(-delta * speedEase))
        vehicle.currentLaneOffset += (targetLaneOffset - vehicle.currentLaneOffset) * (1 - Math.exp(-delta * 4.5))

        const nextPhase = vehicle.phase + delta * vehicle.currentSpeed
        if (nextPhase >= 0.94) {
          vehicle.waitingToRespawn = true
          vehicle.object.visible = false
          vehicle.body.position.set(0, -50, 0)
          vehicle.body.velocity.set(0, 0, 0)
          continue
        }

        vehicle.phase = nextPhase
        const nextPose = getTrafficPose(vehicle.curve, vehicle.phase, vehicle.direction, vehicle.currentLaneOffset)
        if (delta > 1e-5) {
          vehicle.body.velocity.set(
            (nextPose.position.x - vehicle.body.position.x) / delta,
            0,
            (nextPose.position.z - vehicle.body.position.z) / delta,
          )
        } else {
          vehicle.body.velocity.set(0, 0, 0)
        }
        vehicle.body.position.set(nextPose.position.x, nextPose.position.y, nextPose.position.z)
        vehicle.yaw = nextPose.yaw
        vehicle.body.quaternion.setFromAxisAngle(PHYSICS_UP, vehicle.yaw)
        vehicle.body.aabbNeedsUpdate = true

        vehicle.object.position.set(nextPose.position.x, ROAD_SURFACE_Y, nextPose.position.z)
        vehicle.object.rotation.y = vehicle.yaw
      }

      physicsAccumulator += delta
      if (physicsWorld && physicsAccumulator > 0) {
        physicsWorld.step(PHYSICS_STEP, physicsAccumulator, 2)
        physicsAccumulator = 0
      }

      activeComposer?.render(delta)
      frameId = window.requestAnimationFrame(animate)
    }

    frameId = window.requestAnimationFrame(animate)
    return () => window.cancelAnimationFrame(frameId)
  }, [])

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
    const hitResults = raycaster.intersectObjects(roadVisualsRef.current.map(visual => visual.hitArea), false)
    const road = hitResults[0]?.object.userData.road as Road | undefined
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
