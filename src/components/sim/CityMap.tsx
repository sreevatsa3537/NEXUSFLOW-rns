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
  onArrival?: () => void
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

interface SpeedTrailMesh {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  baseOpacity: number
  baseScale: number
}

interface AfterimageLayer {
  group: THREE.Group
  materials: THREE.MeshBasicMaterial[]
  baseOffset: number
  baseOpacity: number
}

interface WindStreak {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  angle: number
  radius: number
  z: number
  speed: number
  baseLength: number
}

const WORLD_SCALE = 0.55
const ROAD_WIDTH = 3.2
const MAIN_LANE_OFFSET = 0.82
const NPC_LANE_OFFSET = 0.82
const ROAD_SURFACE_Y = 0.035
const MAIN_CAR_SCALE = 0.62
const MAIN_CAR_COLLIDER = new CANNON.Vec3(0.86, 0.25, 0.44)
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

// AAA racing-game 15-tap radial zoom + corner-whip directional motion blur + chromatic split + speed vignette
const MOTION_BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0 },
    uTurnBlur: { value: new THREE.Vector2(0, 0) },
    uChromatic: { value: 0 },
    uVignette: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.44) },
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
    uniform vec2 uTurnBlur;
    uniform float uChromatic;
    uniform float uVignette;
    uniform vec2 uCenter;
    varying vec2 vUv;

    void main() {
      if (uStrength <= 0.0001 && length(uTurnBlur) <= 0.0001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      vec2 offsetVec = vUv - uCenter;
      float dist = length(offsetVec);
      float edgeMask = smoothstep(0.06, 0.56, dist);
      vec2 radialDir = dist > 0.0001 ? (offsetVec / dist) : vec2(0.0);
      vec2 stepVec = radialDir * uStrength * edgeMask + uTurnBlur * (0.35 + edgeMask * 0.65);

      vec3 accum = vec3(0.0);
      float weightSum = 0.0;
      for (int i = 0; i < 15; i++) {
        float t = float(i) / 14.0;
        float weight = exp(-t * 1.45);
        vec2 sampleUv = clamp(vUv - stepVec * t, vec2(0.001), vec2(0.999));
        vec2 chromaShift = radialDir * uChromatic * edgeMask * (0.4 + t * 0.9);
        float r = texture2D(tDiffuse, clamp(sampleUv + chromaShift, vec2(0.001), vec2(0.999))).r;
        float g = texture2D(tDiffuse, sampleUv).g;
        float b = texture2D(tDiffuse, clamp(sampleUv - chromaShift, vec2(0.001), vec2(0.999))).b;
        accum += vec3(r, g, b) * weight;
        weightSum += weight;
      }

      vec3 color = accum / weightSum;
      // Subtle high-speed tunnel vignette for racing thrill
      float vig = 1.0 - smoothstep(0.32, 0.96, dist) * uVignette;
      gl_FragColor = vec4(color * vig, 1.0);
    }
  `,
}

// Critically damped spring (Game Programming Gems 4 / Unity SmoothDamp) for buttery AAA camera smoothness
function stepCriticallyDampedSpring(
  current: THREE.Vector3,
  velocity: THREE.Vector3,
  target: THREE.Vector3,
  smoothTime: number,
  dt: number,
) {
  if (dt <= 0) return
  const omega = 2 / Math.max(0.001, smoothTime)
  const x = omega * dt
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const changeX = current.x - target.x
  const changeY = current.y - target.y
  const changeZ = current.z - target.z
  const tempX = (velocity.x + omega * changeX) * dt
  const tempY = (velocity.y + omega * changeY) * dt
  const tempZ = (velocity.z + omega * changeZ) * dt
  velocity.x = (velocity.x - omega * tempX) * exp
  velocity.y = (velocity.y - omega * tempY) * exp
  velocity.z = (velocity.z - omega * tempZ) * exp
  current.x = target.x + (changeX + tempX) * exp
  current.y = target.y + (changeY + tempY) * exp
  current.z = target.z + (changeZ + tempZ) * exp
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

function createSpeedLinesRig(): { group: THREE.Group; streaks: WindStreak[] } {
  const group = new THREE.Group()
  const streaks: WindStreak[] = []
  const geometry = new THREE.BoxGeometry(0.018, 0.018, 1)

  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2 + (i % 3) * 0.14
    // Keep center clear around the hero car; place speed lines along screen periphery
    const radius = 2.75 + (i % 7) * 0.52
    const z = -2.5 - (i / 42) * 16.5
    const baseLength = 1.2 + (i % 5) * 0.45
    const color = i % 4 === 0 ? 0x00f0ff : i % 4 === 1 ? 0x7dd3fc : 0xe2f5ff
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.64, z)
    mesh.scale.set(1, 1, baseLength)
    mesh.visible = false
    group.add(mesh)
    streaks.push({
      mesh,
      material,
      angle,
      radius,
      z,
      speed: 24 + (i % 5) * 5.5,
      baseLength,
    })
  }

  return { group, streaks }
}

function createCar() {
  const car = new THREE.Group()
  const chassis = new THREE.Group()
  car.add(chassis)

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5c6,
    emissive: 0x052834,
    emissiveIntensity: 0.45,
    metalness: 0.84,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  })
  const carbonMaterial = new THREE.MeshStandardMaterial({
    color: 0x0f1620,
    metalness: 0.45,
    roughness: 0.42,
  })
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x071a26,
    emissive: 0x04131c,
    metalness: 0.62,
    roughness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.88,
  })
  const interiorMaterial = new THREE.MeshStandardMaterial({
    color: 0x161f2a,
    roughness: 0.85,
    metalness: 0.12,
  })
  const chromeMaterial = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.92,
    roughness: 0.18,
  })
  const wheelRubberMaterial = new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.86, metalness: 0.08 })
  const alloyMaterial = new THREE.MeshStandardMaterial({ color: 0xd0dce5, metalness: 0.9, roughness: 0.2 })
  const rotorMaterial = new THREE.MeshStandardMaterial({ color: 0x7b8894, metalness: 0.85, roughness: 0.35 })
  const caliperMaterial = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00a8c6,
    emissiveIntensity: 0.7,
    metalness: 0.5,
    roughness: 0.3,
  })
  const wheelBlurMaterial = new THREE.MeshBasicMaterial({
    color: 0x9bd7e8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  })

  const wheelSpinGroups: THREE.Group[] = []
  const frontSteerGroups: THREE.Group[] = []

  const addMesh = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: [number, number, number],
    rotation: [number, number, number] = [0, 0, 0],
    castShadow = true,
  ) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...position)
    mesh.rotation.set(...rotation)
    mesh.castShadow = castShadow
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const lowerShape = new THREE.Shape()
  lowerShape.moveTo(-1.92, 0.28)
  lowerShape.lineTo(1.88, 0.26)
  lowerShape.lineTo(2.08, 0.42)
  lowerShape.lineTo(1.96, 0.68)
  lowerShape.lineTo(1.36, 0.85)
  lowerShape.lineTo(0.86, 0.92)
  lowerShape.lineTo(-1.12, 0.95)
  lowerShape.lineTo(-1.86, 0.88)
  lowerShape.lineTo(-1.98, 0.62)
  lowerShape.closePath()
  const lowerGeometry = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 1.54,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.085,
    bevelThickness: 0.08,
  })
  lowerGeometry.translate(0, 0, -0.77)
  const lowerBody = new THREE.Mesh(lowerGeometry, bodyMaterial)
  lowerBody.castShadow = true
  lowerBody.receiveShadow = true
  chassis.add(lowerBody)

  addMesh(chassis, new THREE.BoxGeometry(0.95, 0.09, 0.86), bodyMaterial, [1.28, 0.86, 0], [0, 0, -0.14])

  const greenhouseShape = new THREE.Shape()
  greenhouseShape.moveTo(-1.26, 0.9)
  greenhouseShape.lineTo(0.92, 0.89)
  greenhouseShape.lineTo(0.38, 1.44)
  greenhouseShape.lineTo(-0.46, 1.45)
  greenhouseShape.closePath()
  const greenhouseGeometry = new THREE.ExtrudeGeometry(greenhouseShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  })
  greenhouseGeometry.translate(0, 0, -0.59)
  const greenhouse = new THREE.Mesh(greenhouseGeometry, glassMaterial)
  greenhouse.castShadow = true
  chassis.add(greenhouse)

  addMesh(chassis, new THREE.BoxGeometry(0.86, 0.05, 0.96), carbonMaterial, [-0.04, 1.47, 0])
  for (const side of [-1, 1]) {
    addMesh(chassis, new THREE.BoxGeometry(1.18, 0.075, 0.09), bodyMaterial, [-0.1, 1.43, side * 0.56])
    addMesh(chassis, new THREE.BoxGeometry(0.68, 0.06, 0.07), bodyMaterial, [0.64, 1.16, side * 0.59], [0, 0, -0.72])
    addMesh(chassis, new THREE.BoxGeometry(0.88, 0.065, 0.085), bodyMaterial, [-0.84, 1.17, side * 0.58], [0, 0, 0.62])
    addMesh(chassis, new THREE.BoxGeometry(1.12, 0.3, 0.14), bodyMaterial, [-1.05, 0.72, side * 0.8], [0, 0, 0.04])
    addMesh(chassis, new THREE.BoxGeometry(0.95, 0.26, 0.12), bodyMaterial, [1.14, 0.64, side * 0.79], [0, 0, -0.05])
    addMesh(chassis, new THREE.BoxGeometry(2.1, 0.09, 0.12), carbonMaterial, [0.02, 0.27, side * 0.84])
    addMesh(chassis, new THREE.BoxGeometry(0.24, 0.032, 0.03), chromeMaterial, [-0.15, 0.86, side * 0.855])
    addMesh(chassis, new THREE.BoxGeometry(0.09, 0.05, 0.14), carbonMaterial, [0.58, 0.96, side * 0.78])
    addMesh(chassis, new THREE.BoxGeometry(0.18, 0.1, 0.16), bodyMaterial, [0.56, 0.99, side * 0.9])
  }

  addMesh(chassis, new THREE.BoxGeometry(0.42, 0.24, 1.02), interiorMaterial, [0.46, 0.98, 0], [0, 0, 0], false)
  for (const side of [-1, 1]) {
    addMesh(chassis, new THREE.BoxGeometry(0.26, 0.42, 0.34), interiorMaterial, [-0.22, 1.06, side * 0.28], [0, 0, 0.2], false)
  }

  addMesh(chassis, new THREE.BoxGeometry(0.32, 0.055, 1.66), carbonMaterial, [1.96, 0.25, 0])
  addMesh(chassis, new THREE.BoxGeometry(0.1, 0.24, 1.24), carbonMaterial, [2.04, 0.43, 0])
  for (const y of [0.38, 0.47]) {
    addMesh(chassis, new THREE.BoxGeometry(0.06, 0.025, 1.18), chromeMaterial, [2.08, y, 0], [0, 0, 0], false)
  }

  addMesh(chassis, new THREE.BoxGeometry(0.22, 0.2, 1.56), carbonMaterial, [-1.96, 0.33, 0])
  for (const z of [-0.55, -0.25, 0.25, 0.55]) {
    addMesh(chassis, new THREE.BoxGeometry(0.18, 0.16, 0.035), carbonMaterial, [-2.02, 0.3, z], [0, 0, 0], false)
  }
  for (const z of [-0.42, 0.42]) {
    addMesh(chassis, new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12), chromeMaterial, [-2.04, 0.33, z], [0, 0, Math.PI / 2], false)
  }
  for (const z of [-0.48, 0.48]) {
    addMesh(chassis, new THREE.BoxGeometry(0.12, 0.2, 0.05), carbonMaterial, [-1.76, 1.01, z])
  }
  addMesh(chassis, new THREE.BoxGeometry(0.26, 0.045, 1.56), carbonMaterial, [-1.84, 1.12, 0], [0, 0, 0.08])

  const plateMaterial = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  })
  addMesh(chassis, new THREE.BoxGeometry(0.03, 0.13, 0.44), plateMaterial, [-2.01, 0.56, 0], [0, 0, 0], false)

  const headlightMaterial = new THREE.MeshStandardMaterial({
    color: 0xe6fdff,
    emissive: 0x99f6ff,
    emissiveIntensity: 4.0,
  })
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: 0x7ceeff,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  for (const z of [-0.56, 0.56]) {
    addMesh(chassis, new THREE.BoxGeometry(0.12, 0.11, 0.38), headlightMaterial, [1.98, 0.64, z], [0, z > 0 ? -0.18 : 0.18, 0], false)
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.8, 18, 1, true), beamMaterial)
    beam.position.set(4.35, 0.42, z * 0.95)
    beam.rotation.z = Math.PI / 2 + 0.06
    chassis.add(beam)
  }

  const tailLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff284f,
    emissive: 0xff123c,
    emissiveIntensity: 2.3,
  })
  addMesh(chassis, new THREE.BoxGeometry(0.06, 0.085, 1.46), tailLightMaterial, [-1.99, 0.72, 0], [0, 0, 0], false)
  for (const z of [-0.62, 0.62]) {
    addMesh(chassis, new THREE.BoxGeometry(0.09, 0.14, 0.26), tailLightMaterial, [-1.98, 0.72, z], [0, 0, 0], false)
  }

  const underglowMaterial = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.9), underglowMaterial)
  underglow.rotation.x = -Math.PI / 2
  underglow.position.set(0, 0.08, 0)
  car.add(underglow)

  const tireGeometry = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 24)
  const rimBarrelGeometry = new THREE.CylinderGeometry(0.26, 0.26, 0.295, 20)
  const hubGeometry = new THREE.CylinderGeometry(0.07, 0.07, 0.31, 12)
  const spokeGeometry = new THREE.BoxGeometry(0.46, 0.045, 0.03)
  const rotorGeometry = new THREE.CylinderGeometry(0.21, 0.21, 0.06, 18)
  const caliperGeometry = new THREE.BoxGeometry(0.11, 0.17, 0.09)
  const blurRingGeometry = new THREE.RingGeometry(0.085, 0.26, 24)

  for (const x of [-1.22, 1.24]) {
    for (const side of [-1, 1]) {
      const z = side * 0.82
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 8, 20, Math.PI), carbonMaterial)
      arch.position.set(x, 0.4, side * 0.81)
      arch.castShadow = true
      chassis.add(arch)

      const wheelHousing = new THREE.Group()
      wheelHousing.position.set(x, 0.39, z)

      const caliper = new THREE.Mesh(caliperGeometry, caliperMaterial)
      caliper.position.set(x > 0 ? -0.13 : 0.13, 0.05, -side * 0.04)
      wheelHousing.add(caliper)

      const spinGroup = new THREE.Group()
      const tire = new THREE.Mesh(tireGeometry, wheelRubberMaterial)
      tire.rotation.x = Math.PI / 2
      tire.castShadow = true
      spinGroup.add(tire)

      const barrel = new THREE.Mesh(rimBarrelGeometry, carbonMaterial)
      barrel.rotation.x = Math.PI / 2
      spinGroup.add(barrel)

      const rotor = new THREE.Mesh(rotorGeometry, rotorMaterial)
      rotor.rotation.x = Math.PI / 2
      rotor.position.z = -side * 0.03
      spinGroup.add(rotor)

      const hub = new THREE.Mesh(hubGeometry, alloyMaterial)
      hub.rotation.x = Math.PI / 2
      spinGroup.add(hub)

      for (let s = 0; s < 5; s++) {
        const spoke = new THREE.Mesh(spokeGeometry, alloyMaterial)
        spoke.rotation.z = (s * Math.PI) / 5
        spoke.position.z = side * 0.138
        spinGroup.add(spoke)
      }

      const blurDisc = new THREE.Mesh(blurRingGeometry, wheelBlurMaterial)
      blurDisc.position.z = side * 0.158
      spinGroup.add(blurDisc)

      wheelHousing.add(spinGroup)
      car.add(wheelHousing)
      wheelSpinGroups.push(spinGroup)
      if (x > 0) frontSteerGroups.push(wheelHousing)
    }
  }

  const beacon = new THREE.Group()
  beacon.position.set(-0.08, 1.54, 0)
  beacon.visible = false
  const beaconBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.72), carbonMaterial)
  beacon.add(beaconBase)
  const beaconRedMat = new THREE.MeshStandardMaterial({ color: 0xff2a5f, emissive: 0xff174b, emissiveIntensity: 4 })
  const beaconBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 4 })
  const beaconRed = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.3), beaconRedMat)
  beaconRed.position.set(0, 0.05, -0.18)
  const beaconBlue = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.3), beaconBlueMat)
  beaconBlue.position.set(0, 0.05, 0.18)
  beacon.add(beaconRed, beaconBlue)
  chassis.add(beacon)

  // 6 smooth-stepped 3D game motion-blur afterimage ghosts trailing behind the car
  const afterimageLayers: AfterimageLayer[] = [
    createCarAfterimage([lowerBody, greenhouse], 0.24, 0.18),
    createCarAfterimage([lowerBody, greenhouse], 0.52, 0.13),
    createCarAfterimage([lowerBody, greenhouse], 0.86, 0.095),
    createCarAfterimage([lowerBody, greenhouse], 1.24, 0.065),
    createCarAfterimage([lowerBody, greenhouse], 1.66, 0.042),
    createCarAfterimage([lowerBody, greenhouse], 2.12, 0.024),
  ]
  for (const layer of afterimageLayers) chassis.add(layer.group)

  // Glowing game-style taillight light-trails, spoiler aero ribbons, and ground-level tire wake streaks
  const speedTrails: SpeedTrailMesh[] = []
  const trailConfigs = [
    { x: -2.02, y: 0.72, z: -0.62, color: 0xff2452, w: 0.11, opacity: 0.62, scale: 3.4 },
    { x: -2.02, y: 0.72, z: 0.62, color: 0xff2452, w: 0.11, opacity: 0.62, scale: 3.4 },
    { x: -1.86, y: 1.12, z: -0.75, color: 0x00f0ff, w: 0.06, opacity: 0.44, scale: 2.8 },
    { x: -1.86, y: 1.12, z: 0.75, color: 0x00f0ff, w: 0.06, opacity: 0.44, scale: 2.8 },
    { x: -1.7, y: 0.14, z: -0.82, color: 0x38bdf8, w: 0.14, opacity: 0.28, scale: 3.1 },
    { x: -1.7, y: 0.14, z: 0.82, color: 0x38bdf8, w: 0.14, opacity: 0.28, scale: 3.1 },
  ]
  for (const cfg of trailConfigs) {
    const geom = new THREE.PlaneGeometry(1, cfg.w)
    geom.translate(-0.5, 0, 0)
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geom, mat)
    mesh.position.set(cfg.x, cfg.y, cfg.z)
    mesh.rotation.x = -Math.PI / 2
    chassis.add(mesh)
    speedTrails.push({ mesh, material: mat, baseOpacity: cfg.opacity, baseScale: cfg.scale })
  }

  return {
    car,
    chassis,
    bodyMaterial,
    tailLightMaterial,
    underglowMaterial,
    caliperMaterial,
    wheelBlurMaterial,
    beacon,
    beaconRedMat,
    beaconBlueMat,
    wheelSpinGroups,
    frontSteerGroups,
    afterimageLayers,
    speedTrails,
  }
}

function createCarAfterimage(
  sourceMeshes: THREE.Mesh[],
  baseOffset: number,
  baseOpacity: number,
): AfterimageLayer {
  const group = new THREE.Group()
  group.position.x = -baseOffset
  group.visible = false
  const materials: THREE.MeshBasicMaterial[] = []

  for (const source of sourceMeshes) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x2de2ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    materials.push(mat)
    const silhouette = new THREE.Mesh(source.geometry, mat)
    silhouette.position.copy(source.position)
    silhouette.rotation.copy(source.rotation)
    silhouette.scale.copy(source.scale)
    group.add(silhouette)
  }

  return { group, materials, baseOffset, baseOpacity }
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
  onArrival,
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
  const chassisRef = useRef<THREE.Group | null>(null)
  const bodyMaterialRef = useRef<THREE.MeshPhysicalMaterial | null>(null)
  const tailLightMaterialRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const underglowMaterialRef = useRef<THREE.MeshBasicMaterial | null>(null)
  const caliperMaterialRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const wheelBlurMaterialRef = useRef<THREE.MeshBasicMaterial | null>(null)
  const beaconRef = useRef<THREE.Group | null>(null)
  const beaconRedMatRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const beaconBlueMatRef = useRef<THREE.MeshStandardMaterial | null>(null)
  const wheelSpinGroupsRef = useRef<THREE.Group[]>([])
  const frontSteerGroupsRef = useRef<THREE.Group[]>([])
  const afterimageLayersRef = useRef<AfterimageLayer[]>([])
  const speedTrailsRef = useRef<SpeedTrailMesh[]>([])
  const windStreaksRef = useRef<WindStreak[]>([])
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
  const mainSpeedFactorRef = useRef(0.06)
  const launchBoostRef = useRef(1)
  const arrivalNotifiedRef = useRef(false)
  const arrivalTimerRef = useRef<number | null>(null)
  const previousVehiclePositionRef = useRef(new THREE.Vector3())
  const emergencyModeRef = useRef(emergencyMode)
  const raycasterRef = useRef(new THREE.Raycaster())
  const pointerRef = useRef(new THREE.Vector2())
  const callbackRef = useRef({ onRoadClick, onSVGClick, onArrival })
  const intersections = graph.intersections
  const roadsRef = useRef(graph.roads)

  useEffect(() => {
    callbackRef.current = { onRoadClick, onSVGClick, onArrival }
  }, [onRoadClick, onSVGClick, onArrival])

  useEffect(() => {
    roadsRef.current = graph.roads
  }, [graph.roads])

  useEffect(() => {
    emergencyModeRef.current = emergencyMode
  }, [emergencyMode])

  // Effect 1: Build core 3D city scene, camera-mounted speed lines, buildings, trees, and GT hero car
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x070c13)
    scene.fog = new THREE.Fog(0x070c13, 45, 115)

    const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 180)
    camera.position.set(0, 20, 32)
    camera.lookAt(0, 0, 0)
    // Add camera to scene so camera-attached 3D wind/speed streaks render properly
    const speedLinesRig = createSpeedLinesRig()
    camera.add(speedLinesRig.group)
    scene.add(camera)

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap

    scene.add(new THREE.HemisphereLight(0xb2d4f5, 0x263344, 2.8))
    scene.add(new THREE.AmbientLight(0x7898b8, 0.95))
    const moonLight = new THREE.DirectionalLight(0xcbeaff, 3.2)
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

    const carRig = createCar()
    carRig.car.scale.setScalar(MAIN_CAR_SCALE)
    carRig.car.visible = false
    carRig.car.castShadow = true
    scene.add(carRig.car)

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
    carRef.current = carRig.car
    chassisRef.current = carRig.chassis
    bodyMaterialRef.current = carRig.bodyMaterial
    tailLightMaterialRef.current = carRig.tailLightMaterial
    underglowMaterialRef.current = carRig.underglowMaterial
    caliperMaterialRef.current = carRig.caliperMaterial
    wheelBlurMaterialRef.current = carRig.wheelBlurMaterial
    beaconRef.current = carRig.beacon
    beaconRedMatRef.current = carRig.beaconRedMat
    beaconBlueMatRef.current = carRig.beaconBlueMat
    wheelSpinGroupsRef.current = carRig.wheelSpinGroups
    frontSteerGroupsRef.current = carRig.frontSteerGroups
    afterimageLayersRef.current = carRig.afterimageLayers
    speedTrailsRef.current = carRig.speedTrails
    windStreaksRef.current = speedLinesRig.streaks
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
      if (arrivalTimerRef.current !== null) {
        window.clearTimeout(arrivalTimerRef.current)
        arrivalTimerRef.current = null
      }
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
      chassisRef.current = null
      routeMeshRef.current = null
      altRouteMeshRef.current = null
      pullOverBayMeshRef.current = null
      routeDataRef.current = null
      routeKeyRef.current = ''
      roadVisualsRef.current = []
      trafficVehiclesRef.current = []
      buildingBoundsRef.current = []
      roadSamplesRef.current = []
      afterimageLayersRef.current = []
      speedTrailsRef.current = []
      windStreaksRef.current = []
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
      alignTrafficToDedicatedLanes(trafficVehiclesRef.current, routeData.roadDirections)
    }

    if (routeChanged) {
      routeKeyRef.current = nextRouteKey
      progressRef.current = 0
      mainSpeedFactorRef.current = 0.06
      launchBoostRef.current = 1.0
      arrivalNotifiedRef.current = false
      if (arrivalTimerRef.current !== null) {
        window.clearTimeout(arrivalTimerRef.current)
        arrivalTimerRef.current = null
      }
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

  // Effect 5: Update road, route, wind-streak, and hero car palette on mode/selection changes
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
        bodyMaterial.color.setHex(emergencyMode ? 0xe52b50 : 0x0ea5c6)
        bodyMaterial.emissive.setHex(emergencyMode ? 0x5b0d1e : 0x052834)
      }
      if (underglowMaterialRef.current) {
        underglowMaterialRef.current.color.setHex(emergencyMode ? 0xff2a5f : 0x00f0ff)
      }
      if (caliperMaterialRef.current) {
        caliperMaterialRef.current.color.setHex(emergencyMode ? 0xff2a5f : 0x00e5ff)
        caliperMaterialRef.current.emissive.setHex(emergencyMode ? 0xc8103c : 0x00a8c6)
      }
      if (beaconRef.current) beaconRef.current.visible = emergencyMode
      for (const layer of afterimageLayersRef.current) {
        for (const mat of layer.materials) {
          mat.color.setHex(emergencyMode ? 0xff3b6b : 0x2de2ff)
        }
      }
    }

    windStreaksRef.current.forEach((streak, idx) => {
      if (emergencyMode) {
        streak.material.color.setHex(idx % 3 === 0 ? 0xff315f : idx % 3 === 1 ? 0x38bdf8 : 0xfde68a)
      } else {
        streak.material.color.setHex(idx % 4 === 0 ? 0x00f0ff : idx % 4 === 1 ? 0x7dd3fc : 0xe2f5ff)
      }
    })

    const routeMaterial = routeMeshRef.current?.material
    if (routeMaterial instanceof THREE.MeshStandardMaterial) {
      routeMaterial.color.setHex(emergencyMode ? 0xff315f : 0x00e9ff)
      routeMaterial.emissive.setHex(emergencyMode ? 0xff174e : 0x00d7f0)
    }
  }, [graph.roads, path, edges, altEdges, selectedRoadId, emergencyMode])

  // Effect 6: AAA smooth critically-damped follow camera + procedural shake + rich racing motion blur
  useEffect(() => {
    let frameId = 0
    let lastTime = 0
    const cameraSpringPos = new THREE.Vector3(0, 20, 32)
    const cameraSpringVel = new THREE.Vector3()
    const lookSpringPos = new THREE.Vector3(0, 0, 0)
    const lookSpringVel = new THREE.Vector3()
    const desiredPosition = new THREE.Vector3()
    const resolvedPosition = new THREE.Vector3()
    const cameraScratch = new THREE.Vector3()
    const cameraAnchor = new THREE.Vector3()
    const desiredLookAt = new THREE.Vector3()
    const mainDirection = new THREE.Vector3(1, 0, 0)
    const side = new THREE.Vector3()
    const nextDirection = new THREE.Vector3()
    const cameraDirection = new THREE.Vector3(1, 0, 0)
    const cameraHeight = new THREE.Vector3(0, 3.85, 0)
    const lookHeight = new THREE.Vector3(0, 0.85, 0)
    const mainPos = new THREE.Vector3()
    const projectedCar = new THREE.Vector3()
    const trafficForward = new THREE.Vector3()
    const trafficRight = new THREE.Vector3()
    const otherForward = new THREE.Vector3()
    let physicsAccumulator = 0
    let hasCameraDirection = false
    let smoothedSpeedNorm = 0
    let smoothedSteer = 0
    let smoothedRoll = 0
    let smoothedPitch = 0
    let smoothedCamRoll = 0
    let smoothedTurnBlur = 0

    const animate = (time: number) => {
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0
      lastTime = time
      const tSec = time * 0.001

      const carObject = carRef.current
      const chassisObject = chassisRef.current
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
        const routeDuration = Math.max(7.0, totalLength * 0.35) / VEHICLE_SPEED_MULTIPLIER
        const currentProgress = progressRef.current

        let targetSpeedFactor = isEmergency ? 1.28 : 1.0
        const remainingDist = (1 - currentProgress) * totalLength
        if (currentProgress >= 0.999) {
          targetSpeedFactor = 0
        } else if (remainingDist < 4.4) {
          targetSpeedFactor = Math.min(targetSpeedFactor, THREE.MathUtils.clamp(remainingDist / 4.4, 0.2, 1))
        }

        const prevSpeedFactor = mainSpeedFactorRef.current
        const speedEaseRate = targetSpeedFactor < prevSpeedFactor ? 6.2 : 2.9
        mainSpeedFactorRef.current += (targetSpeedFactor - prevSpeedFactor) * (1 - Math.exp(-delta * speedEaseRate))
        const accelDelta = mainSpeedFactorRef.current - prevSpeedFactor

        // Decay launch thrill pulse smoothly over the first ~1.3s of acceleration
        launchBoostRef.current *= Math.exp(-delta * 2.1)

        if (progressRef.current < 1) {
          const step = (delta / routeDuration) * mainSpeedFactorRef.current
          progressRef.current = Math.min(1, progressRef.current + step)
        }

        const progress = progressRef.current
        mainParked = progress >= 0.999
        mainActiveOnRoad = !mainParked

        if (mainParked && !arrivalNotifiedRef.current) {
          arrivalNotifiedRef.current = true
          if (arrivalTimerRef.current !== null) window.clearTimeout(arrivalTimerRef.current)
          arrivalTimerRef.current = window.setTimeout(() => {
            arrivalTimerRef.current = null
            callbackRef.current.onArrival?.()
          }, 950)
        }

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

        let targetSteering = 0
        if (mainParked) {
          for (const wheel of frontSteerGroupsRef.current) {
            wheel.rotation.y += (0 - wheel.rotation.y) * (1 - Math.exp(-delta * 6))
          }
        } else {
          const nextTangent = routeCurve.getTangentAt(Math.min(1, progress + 0.038))
          nextDirection.set(nextTangent.x, 0, nextTangent.z).normalize()
          const nextYaw = Math.atan2(-nextDirection.z, nextDirection.x)
          const steeringDelta = Math.atan2(
            Math.sin(nextYaw - desiredYaw),
            Math.cos(nextYaw - desiredYaw),
          )
          targetSteering = THREE.MathUtils.clamp(steeringDelta * 1.9, -0.52, 0.52)
          for (const wheel of frontSteerGroupsRef.current) wheel.rotation.y = targetSteering
        }

        smoothedSteer += (targetSteering - smoothedSteer) * (1 - Math.exp(-delta * 7.5))

        const distanceTravelled = Math.hypot(
          position.x - previousVehiclePositionRef.current.x,
          position.z - previousVehiclePositionRef.current.z,
        )
        previousVehiclePositionRef.current.set(position.x, ROAD_SURFACE_Y, position.z)

        const instantSpeed = delta > 1e-4 ? distanceTravelled / delta : 0
        const rawSpeedNorm = mainParked ? 0 : THREE.MathUtils.clamp(instantSpeed / 6.2, 0, 1.4)
        smoothedSpeedNorm += (rawSpeedNorm - smoothedSpeedNorm) * (1 - Math.exp(-delta * 5.8))

        // Wheel rotation & speed-reactive alloy blur rings
        const wheelRotation = distanceTravelled / 0.39
        for (const spinGroup of wheelSpinGroupsRef.current) spinGroup.rotation.z += wheelRotation
        if (wheelBlurMaterialRef.current) {
          wheelBlurMaterialRef.current.opacity = THREE.MathUtils.clamp((smoothedSpeedNorm - 0.14) * 0.68, 0, 0.62)
        }

        // Realistic suspension dynamics: body roll into corners, rear squat on launch, nose dive on braking, micro road rumble
        if (chassisObject) {
          const targetRoll = mainParked ? 0 : THREE.MathUtils.clamp(-smoothedSteer * smoothedSpeedNorm * 0.17, -0.095, 0.095)
          const launchSquat = mainParked ? 0 : launchBoostRef.current * 0.032
          const targetPitch = mainParked ? 0 : THREE.MathUtils.clamp(accelDelta * 2.1 + launchSquat, -0.06, 0.065)
          smoothedRoll += (targetRoll - smoothedRoll) * (1 - Math.exp(-delta * 8.5))
          smoothedPitch += (targetPitch - smoothedPitch) * (1 - Math.exp(-delta * 8.5))
          const suspensionHum = mainParked
            ? 0
            : (Math.sin(tSec * 36) * 0.0045 + Math.sin(tSec * 59) * 0.0025) * smoothedSpeedNorm
          chassisObject.position.y = suspensionHum
          chassisObject.rotation.x = smoothedRoll
          chassisObject.rotation.z = smoothedPitch
        }

        if (isEmergency && beaconRedMatRef.current && beaconBlueMatRef.current) {
          const flash = Math.sin(time * 0.024) > 0
          beaconRedMatRef.current.emissiveIntensity = flash ? 5.5 : 0.4
          beaconBlueMatRef.current.emissiveIntensity = flash ? 0.4 : 5.5
        }

        // Richer car-level 3D motion blur: 6 stretched ghosts + curving plasma light trails
        const blurFactor = THREE.MathUtils.clamp((smoothedSpeedNorm - 0.08) / 0.85, 0, 1.35)
        const boostMult = isEmergency ? 1.28 : 1.0
        for (let idx = 0; idx < afterimageLayersRef.current.length; idx++) {
          const layer = afterimageLayersRef.current[idx]
          layer.group.visible = blurFactor > 0.03
          const stretch = 0.72 + blurFactor * 1.35 * boostMult
          layer.group.position.x = -layer.baseOffset * stretch
          // Slight lateral trail arc when cornering so afterimages hug the curved trajectory
          layer.group.position.z = -smoothedSteer * (idx + 1) * 0.14 * blurFactor
          const opacity = layer.baseOpacity * blurFactor * (0.95 + launchBoostRef.current * 0.35)
          for (const mat of layer.materials) {
            mat.opacity = opacity
          }
        }

        for (const trail of speedTrailsRef.current) {
          trail.mesh.visible = blurFactor > 0.05
          trail.mesh.scale.x = 0.35 + blurFactor * trail.baseScale * boostMult
          trail.mesh.rotation.y = -smoothedSteer * 0.35
          trail.material.opacity = THREE.MathUtils.clamp(
            blurFactor * trail.baseOpacity * (isEmergency ? 1.2 : 1.0),
            0,
            0.78,
          )
        }

        if (tailLightMaterialRef.current) {
          tailLightMaterialRef.current.emissiveIntensity = mainParked || mainSpeedFactorRef.current < 0.45 ? 4.2 : 2.3
        }

        // Animate peripheral 3D wind/speed lines streaming past the camera
        const windIntensity = mainParked ? 0 : THREE.MathUtils.clamp((smoothedSpeedNorm - 0.22) * 1.1, 0, 1.25)
        for (const streak of windStreaksRef.current) {
          if (windIntensity <= 0.02) {
            streak.mesh.visible = false
            continue
          }
          streak.mesh.visible = true
          streak.z += delta * streak.speed * (0.7 + smoothedSpeedNorm * 1.35) * boostMult
          if (streak.z > -0.9) {
            streak.z = -17.5 - Math.random() * 3.5
          }
          // Subtle lateral shift with cornering
          const lateralShift = -smoothedSteer * 0.55
          streak.mesh.position.set(
            Math.cos(streak.angle) * streak.radius + lateralShift,
            Math.sin(streak.angle) * streak.radius * 0.64,
            streak.z,
          )
          streak.mesh.scale.z = streak.baseLength * (0.8 + blurFactor * 1.8)
          const depthFade = THREE.MathUtils.clamp((-streak.z - 1.0) / 3.5, 0, 1)
            * THREE.MathUtils.clamp((19.0 + streak.z) / 5.0, 0, 1)
          streak.material.opacity = windIntensity * depthFade * (isEmergency ? 0.42 : 0.3)
        }

        // AAA chase camera direction with smooth cornering lag (swings slightly wide in turns)
        if (!hasCameraDirection) {
          cameraDirection.copy(mainDirection)
          hasCameraDirection = true
        } else {
          cameraDirection.lerp(mainDirection, 1 - Math.exp(-delta * 2.15)).normalize()
        }

        side.set(-cameraDirection.z, 0, cameraDirection.x)
        cameraAnchor.set(mainPos.x, mainPos.y + 1.15, mainPos.z)

        if (mainParked) {
          desiredPosition
            .copy(mainPos)
            .addScaledVector(cameraDirection, -6.2)
            .addScaledVector(side, -routeData.pullOverBay.side * 2.5)
            .add(cameraHeight)
          desiredPosition.y += 0.9
          desiredLookAt.copy(mainPos).addScaledVector(cameraDirection, 1.0).add(lookHeight)
        } else {
          // Elastic pull-back on launch + speed stretch + subtle corner apex swing
          const elasticBack = 7.4 + blurFactor * 1.35 + launchBoostRef.current * 0.95
          const cornerSwing = 0.65 - smoothedSteer * 1.45 * smoothedSpeedNorm
          desiredPosition
            .copy(mainPos)
            .addScaledVector(cameraDirection, -elasticBack)
            .addScaledVector(side, cornerSwing)
            .add(cameraHeight)
          desiredPosition.y -= blurFactor * 0.38 // drop slightly lower at high speed for dramatic ground rush
          desiredLookAt
            .copy(mainPos)
            .addScaledVector(cameraDirection, 8.2 + blurFactor * 1.4)
            .addScaledVector(side, smoothedSteer * 1.1)
            .add(lookHeight)
        }

        resolveDroneCameraPosition(cameraAnchor, desiredPosition, buildings, resolvedPosition, cameraScratch)

        // Critically damped spring for silky C2-continuous AAA smoothness
        const posSmoothTime = mainParked ? 0.42 : 0.24
        const lookSmoothTime = mainParked ? 0.36 : 0.17
        stepCriticallyDampedSpring(cameraSpringPos, cameraSpringVel, resolvedPosition, posSmoothTime, delta)
        enforceCameraOutsideBuildings(cameraAnchor, cameraSpringPos, buildings)
        stepCriticallyDampedSpring(lookSpringPos, lookSpringVel, desiredLookAt, lookSmoothTime, delta)

        // Layered harmonic procedural camera shake (asphalt rumble + throttle launch thrill)
        const speedSq = smoothedSpeedNorm * smoothedSpeedNorm
        const rumbleAmp = mainParked
          ? 0
          : (0.042 * speedSq + 0.048 * launchBoostRef.current * smoothedSpeedNorm) * (isEmergency ? 1.35 : 1.0)
        const shakeX = (
          Math.sin(tSec * 29.7) * 0.52
          + Math.sin(tSec * 53.3 + 1.4) * 0.32
          + Math.cos(tSec * 81.1) * 0.16
        ) * rumbleAmp
        const shakeY = (
          Math.cos(tSec * 34.1 + 0.6) * 0.55
          + Math.sin(tSec * 67.8) * 0.3
          + Math.sin(tSec * 94.3 + 2.1) * 0.15
        ) * rumbleAmp * 0.85
        const shakeRoll = (
          Math.sin(tSec * 24.5 + 0.9) * 0.6
          + Math.cos(tSec * 47.2) * 0.4
        ) * rumbleAmp * 0.24

        // Smooth G-force camera banking into turns
        const targetCamRoll = mainParked ? 0 : THREE.MathUtils.clamp(-smoothedSteer * smoothedSpeedNorm * 0.095, -0.055, 0.055)
        smoothedCamRoll += (targetCamRoll - smoothedCamRoll) * (1 - Math.exp(-delta * 5.5))

        activeCamera.position.set(
          cameraSpringPos.x + side.x * shakeX,
          Math.max(1.5, cameraSpringPos.y + shakeY),
          cameraSpringPos.z + side.z * shakeX,
        )
        activeCamera.lookAt(lookSpringPos)
        activeCamera.rotateZ(smoothedCamRoll + shakeRoll)

        // Dynamic racing-game FOV rush (widens dramatically at speed & launch)
        const targetFov = mainParked
          ? 52
          : 54 + blurFactor * (isEmergency ? 14.5 : 11.5) + launchBoostRef.current * 2.5
        if (Math.abs(activeCamera.fov - targetFov) > 0.02) {
          activeCamera.fov += (targetFov - activeCamera.fov) * (1 - Math.exp(-delta * 4.2))
          activeCamera.updateProjectionMatrix()
        }

        // Update 15-tap radial + corner-whip motion blur, chromatic aberration, and speed vignette
        if (activeBlurPass) {
          projectedCar.copy(mainPos).add(lookHeight).project(activeCamera)
          const centerUniform = activeBlurPass.uniforms['uCenter'].value as THREE.Vector2
          centerUniform.set(
            THREE.MathUtils.clamp(projectedCar.x * 0.5 + 0.5, 0.24, 0.76),
            THREE.MathUtils.clamp(projectedCar.y * 0.5 + 0.5, 0.24, 0.76),
          )
          const targetTurnBlur = mainParked ? 0 : smoothedSteer * smoothedSpeedNorm * 0.028
          smoothedTurnBlur += (targetTurnBlur - smoothedTurnBlur) * (1 - Math.exp(-delta * 7))
          const turnBlurUniform = activeBlurPass.uniforms['uTurnBlur'].value as THREE.Vector2
          turnBlurUniform.set(smoothedTurnBlur, 0)

          activeBlurPass.uniforms['uStrength'].value = mainParked
            ? 0
            : blurFactor * (isEmergency ? 0.048 : 0.036) + launchBoostRef.current * 0.012 * smoothedSpeedNorm
          activeBlurPass.uniforms['uChromatic'].value = mainParked
            ? 0
            : blurFactor * (isEmergency ? 0.0088 : 0.006)
          activeBlurPass.uniforms['uVignette'].value = mainParked
            ? 0
            : THREE.MathUtils.clamp(blurFactor * (isEmergency ? 0.34 : 0.24), 0, 0.42)
        }
      } else if (activeCamera && activeComposer) {
        if (carRef.current) carRef.current.visible = false
        for (const layer of afterimageLayersRef.current) layer.group.visible = false
        for (const trail of speedTrailsRef.current) trail.mesh.visible = false
        for (const streak of windStreaksRef.current) streak.mesh.visible = false
        desiredPosition.set(0, 24, 34)
        desiredLookAt.set(0, 0, 0)
        stepCriticallyDampedSpring(cameraSpringPos, cameraSpringVel, desiredPosition, 0.45, delta)
        stepCriticallyDampedSpring(lookSpringPos, lookSpringVel, desiredLookAt, 0.45, delta)
        activeCamera.position.copy(cameraSpringPos)
        activeCamera.lookAt(lookSpringPos)
        if (activeBlurPass) {
          activeBlurPass.uniforms['uStrength'].value = 0
          activeBlurPass.uniforms['uChromatic'].value = 0
          activeBlurPass.uniforms['uVignette'].value = 0
          ;(activeBlurPass.uniforms['uTurnBlur'].value as THREE.Vector2).set(0, 0)
        }
      }

      // Update NPC traffic in their dedicated separate lane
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

        if (mainActiveOnRoad) {
          const endJunction = vehicle.direction === 1 ? vehicle.toPos : vehicle.fromPos
          const mainDistToJunction = Math.hypot(mainPos.x - endJunction.x, mainPos.z - endJunction.z)
          const mainDistToNpc = Math.hypot(mainPos.x - currentPose.position.x, mainPos.z - currentPose.position.z)

          if (!isOnRouteRoad && vehicle.phase >= 0.66 && vehicle.phase <= 0.8 && mainDistToJunction < 7.8) {
            targetSpeed = 0
          } else if (!isOnRouteRoad && mainDistToNpc < 4.6) {
            const dx = mainPos.x - currentPose.position.x
            const dz = mainPos.z - currentPose.position.z
            const forwardProj = dx * trafficForward.x + dz * trafficForward.z
            const lateralProj = Math.abs(dx * trafficRight.x + dz * trafficRight.z)
            const headingDot = mainDirection.x * trafficForward.x + mainDirection.z * trafficForward.z
            if (forwardProj > 0.4 && forwardProj < 4.2 && lateralProj < 1.35 && Math.abs(headingDot) < 0.72) {
              targetSpeed = 0
            }
          }

          if (isEmergency && mainDistToNpc < 6.5) {
            targetLaneOffset = vehicle.laneOffset + 0.25
          }
        }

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
