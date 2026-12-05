import { useEffect, useRef } from 'react'

const CONFIG = {
  INTERACTION_RADIUS: 14,
  PARTICLE_RADIUS_MIN: 1.0,
  PARTICLE_RADIUS_MAX: 1.4,
  BREAKAWAY_IMPULSE_MIN: 0.8,
  BREAKAWAY_IMPULSE_MAX: 2.2,
  AIR_DRAG: 0.992,
  AIR_CURRENT: 0.002,
  STOP_SPEED_EPSILON: 0.1,
  RETURN_EASING: 0.075,
  BUILD_EASING: 0.14,
  BUILD_STAGGER: 0.55,
} as const

const STATE_IDLE = 0
const STATE_FLYING = 1
const STATE_SCATTERED = 2
const STATE_RETURNING = 3
const STATE_BUILDING = 4
const COLORS = ['#00F0FF', '#38BDF8', '#10B981', '#7DD3FC']
const TWO_PI = Math.PI * 2
const FIXED_DT = 1 / 60

interface ParticleBuffers {
  count: number
  homeX: Float32Array
  homeY: Float32Array
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  radius: Float32Array
  color: Uint8Array
  state: Uint8Array
  age: Float32Array
}

interface MouseState {
  x: number
  y: number
  prevX: number
  prevY: number
  active: boolean
  initialized: boolean
}

function createParticleBuffers(width: number, height: number): ParticleBuffers {
  if (width <= 0 || height <= 0) {
    return {
      count: 0,
      homeX: new Float32Array(0),
      homeY: new Float32Array(0),
      x: new Float32Array(0),
      y: new Float32Array(0),
      vx: new Float32Array(0),
      vy: new Float32Array(0),
      radius: new Float32Array(0),
      color: new Uint8Array(0),
      state: new Uint8Array(0),
      age: new Float32Array(0),
    }
  }

  const mask = document.createElement('canvas')
  mask.width = Math.ceil(width)
  mask.height = Math.ceil(height)
  const maskContext = mask.getContext('2d')
  if (!maskContext) throw new Error('Unable to create the NEXUSFLOW particle mask')

  let fontSize = Math.min(154, width * 0.12, height * 0.2)
  maskContext.font = `700 ${fontSize}px "Space Grotesk", Arial, sans-serif`
  let wordWidth = maskContext.measureText('NEXUSFLOW').width
  let logoSize = fontSize * 0.72
  let gap = fontSize * 0.22
  const fit = Math.min(1, width * 0.9 / (wordWidth + logoSize + gap))
  fontSize *= fit
  maskContext.font = `700 ${fontSize}px "Space Grotesk", Arial, sans-serif`
  wordWidth = maskContext.measureText('NEXUSFLOW').width
  logoSize = fontSize * 0.72
  gap = fontSize * 0.22

  const groupWidth = logoSize + gap + wordWidth
  const left = (width - groupWidth) / 2
  const centerY = height * 0.44
  const logoCenterX = left + logoSize / 2
  const logoCenterY = centerY
  const logoLeft = left
  const node = (x: number, y: number, radius: number) => {
    maskContext.beginPath()
    maskContext.arc(x, y, radius, 0, TWO_PI)
    maskContext.fill()
  }

  maskContext.strokeStyle = '#ffffff'
  maskContext.fillStyle = '#ffffff'
  maskContext.lineWidth = logoSize * 0.065
  maskContext.lineCap = 'round'
  maskContext.lineJoin = 'round'
  maskContext.beginPath()
  maskContext.moveTo(logoLeft + logoSize * 0.18, logoCenterY)
  maskContext.lineTo(logoCenterX, logoCenterY)
  maskContext.lineTo(logoLeft + logoSize * 0.82, logoCenterY - logoSize * 0.3)
  maskContext.moveTo(logoCenterX, logoCenterY)
  maskContext.lineTo(logoLeft + logoSize * 0.82, logoCenterY + logoSize * 0.3)
  maskContext.stroke()

  const nodeRadius = logoSize * 0.09
  node(logoLeft + logoSize * 0.18, logoCenterY, nodeRadius)
  node(logoCenterX, logoCenterY, nodeRadius * 1.2)
  node(logoLeft + logoSize * 0.82, logoCenterY - logoSize * 0.3, nodeRadius)
  node(logoLeft + logoSize * 0.82, logoCenterY + logoSize * 0.3, nodeRadius)

  maskContext.font = `700 ${fontSize}px "Space Grotesk", Arial, sans-serif`
  maskContext.textAlign = 'left'
  maskContext.textBaseline = 'middle'
  maskContext.fillText('NEXUSFLOW', left + logoSize + gap, centerY)

  const homesX: number[] = []
  const homesY: number[] = []
  const radii: number[] = []
  const colors: number[] = []
  const boundsHeight = Math.max(logoSize, fontSize * 1.2)
  const sampleStep = Math.max(2.4, Math.min(3.2, width / 400))
  const image = maskContext.getImageData(
    Math.max(0, Math.floor(left - 2)),
    Math.max(0, Math.floor(centerY - boundsHeight / 2 - 2)),
    Math.min(mask.width, Math.ceil(groupWidth + 4)),
    Math.min(mask.height, Math.ceil(boundsHeight + 4)),
  )
  const sampleLeft = Math.max(0, Math.floor(left - 2))
  const sampleTop = Math.max(0, Math.floor(centerY - boundsHeight / 2 - 2))
  const seed = { value: 0 }

  for (let y = sampleTop; y < sampleTop + image.height; y += sampleStep) {
    for (let x = sampleLeft; x < sampleLeft + image.width; x += sampleStep) {
      const pixel = (Math.floor(y - sampleTop) * image.width + Math.floor(x - sampleLeft)) * 4
      if (image.data[pixel + 3] < 48) continue

      homesX.push(x)
      homesY.push(y)
      radii.push(
        CONFIG.PARTICLE_RADIUS_MIN +
        (seed.value % 3) / 2 * (CONFIG.PARTICLE_RADIUS_MAX - CONFIG.PARTICLE_RADIUS_MIN),
      )
      colors.push(seed.value % COLORS.length)
      seed.value++
    }
  }

  const count = homesX.length
  return {
    count,
    homeX: new Float32Array(homesX),
    homeY: new Float32Array(homesY),
    x: new Float32Array(homesX),
    y: new Float32Array(homesY),
    vx: new Float32Array(count),
    vy: new Float32Array(count),
    radius: new Float32Array(radii),
    color: new Uint8Array(colors),
    state: new Uint8Array(count),
    age: new Float32Array(count),
  }
}

export function CityModel({ rebuilding }: { rebuilding: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rebuildingRef = useRef(rebuilding)
  const requestFrameRef = useRef<() => void>(() => {})

  useEffect(() => {
    rebuildingRef.current = rebuilding
    requestFrameRef.current()
  }, [rebuilding])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    let particles = createParticleBuffers(0, 0)
    let width = 0
    let height = 0
    let pixelRatio = 1
    let bounds = canvas.getBoundingClientRect()
    let frameId: number | null = null
    let previousFrame = 0
    let accumulator = 0
    let movingParticleCount = 0
    let hasAnimatedInitialBuild = false
    let drawPending = true
    const mouse: MouseState = {
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      active: false,
      initialized: false,
    }
    let scheduleRender = () => {}

    const triggerSegment = () => {
      if (!mouse.active || rebuildingRef.current) return false

      const dx = mouse.x - mouse.prevX
      const dy = mouse.y - mouse.prevY
      const lengthSquared = dx * dx + dy * dy
      const radiusSquared = CONFIG.INTERACTION_RADIUS * CONFIG.INTERACTION_RADIUS
      let triggered = false

      for (let i = 0; i < particles.count; i++) {
        if (particles.state[i] !== STATE_IDLE) continue

        const fromX = particles.x[i] - mouse.prevX
        const fromY = particles.y[i] - mouse.prevY
        let progress = 0
        if (lengthSquared > 0) {
          progress = Math.max(0, Math.min(1, (fromX * dx + fromY * dy) / lengthSquared))
        }
        const nearestX = mouse.prevX + dx * progress
        const nearestY = mouse.prevY + dy * progress
        const offsetX = particles.x[i] - nearestX
        const offsetY = particles.y[i] - nearestY
        if (offsetX * offsetX + offsetY * offsetY >= radiusSquared) continue

        const offsetLength = Math.sqrt(offsetX * offsetX + offsetY * offsetY) || 1
        const cursorLength = Math.sqrt(lengthSquared) || 1
        const noiseAngle = Math.random() * TWO_PI
        const directionX = offsetX / offsetLength * 0.7 +
          dx / cursorLength * 0.45 + Math.cos(noiseAngle) * 0.35
        const directionY = offsetY / offsetLength * 0.7 +
          dy / cursorLength * 0.45 + Math.sin(noiseAngle) * 0.35
        const directionLength = Math.sqrt(directionX * directionX + directionY * directionY) || 1
        const impulse = CONFIG.BREAKAWAY_IMPULSE_MIN +
          Math.random() * (CONFIG.BREAKAWAY_IMPULSE_MAX - CONFIG.BREAKAWAY_IMPULSE_MIN)
        particles.vx[i] = directionX / directionLength * impulse
        particles.vy[i] = directionY / directionLength * impulse - 0.35
        particles.age[i] = 0
        particles.state[i] = STATE_FLYING
        movingParticleCount++
        triggered = true
      }
      return triggered
    }

    const stepPhysics = () => {
      for (let i = 0; i < particles.count; i++) {
        let state = particles.state[i]
        if (
          rebuildingRef.current &&
          (state === STATE_FLYING || state === STATE_SCATTERED || state === STATE_BUILDING)
        ) {
          if (state === STATE_SCATTERED) movingParticleCount++
          particles.state[i] = STATE_RETURNING
          state = STATE_RETURNING
        }

        if (state === STATE_BUILDING) {
          particles.age[i] += FIXED_DT
          if (particles.age[i] < 0) continue

          const deltaX = particles.homeX[i] - particles.x[i]
          const deltaY = particles.homeY[i] - particles.y[i]
          particles.x[i] += deltaX * CONFIG.BUILD_EASING
          particles.y[i] += deltaY * CONFIG.BUILD_EASING

          if (deltaX * deltaX + deltaY * deltaY < 0.5) {
            particles.x[i] = particles.homeX[i]
            particles.y[i] = particles.homeY[i]
            particles.state[i] = STATE_IDLE
            movingParticleCount--
          }
        } else if (state === STATE_FLYING) {
          particles.age[i] += FIXED_DT
          const phase = particles.age[i] * 2.1 + i * 0.17
          particles.vx[i] += Math.sin(phase) * CONFIG.AIR_CURRENT
          particles.vy[i] += Math.cos(phase * 0.73) * CONFIG.AIR_CURRENT
          particles.vx[i] *= CONFIG.AIR_DRAG
          particles.vy[i] *= CONFIG.AIR_DRAG
          particles.x[i] += particles.vx[i]
          particles.y[i] += particles.vy[i]

          const speedSquared = particles.vx[i] * particles.vx[i] +
            particles.vy[i] * particles.vy[i]
          if (speedSquared < CONFIG.STOP_SPEED_EPSILON * CONFIG.STOP_SPEED_EPSILON) {
            particles.vx[i] = 0
            particles.vy[i] = 0
            particles.state[i] = STATE_SCATTERED
            movingParticleCount--
          }
        } else if (state === STATE_RETURNING) {
          const deltaX = particles.homeX[i] - particles.x[i]
          const deltaY = particles.homeY[i] - particles.y[i]
          particles.x[i] += deltaX * CONFIG.RETURN_EASING
          particles.y[i] += deltaY * CONFIG.RETURN_EASING

          if (deltaX * deltaX + deltaY * deltaY < 0.5) {
            particles.x[i] = particles.homeX[i]
            particles.y[i] = particles.homeY[i]
            particles.vx[i] = 0
            particles.vy[i] = 0
            particles.age[i] = 0
            particles.state[i] = STATE_IDLE
            movingParticleCount--
          }
        }
      }
    }

    const draw = () => {
      context.clearRect(0, 0, width, height)
      for (let i = 0; i < particles.count; i++) {
        context.fillStyle = COLORS[particles.color[i]]
        context.beginPath()
        context.arc(particles.x[i], particles.y[i], particles.radius[i], 0, TWO_PI)
        context.fill()
      }
    }

    const render = (time: number) => {
      frameId = null
      const elapsed = previousFrame
        ? Math.min((time - previousFrame) / 1000, 0.1)
        : FIXED_DT
      previousFrame = time
      accumulator += elapsed

      let stepped = false
      while (accumulator >= FIXED_DT) {
        stepPhysics()
        accumulator -= FIXED_DT
        stepped = true
      }

      if (stepped || drawPending) {
        draw()
        drawPending = false
      }
      if (movingParticleCount > 0) scheduleRender()
    }

    scheduleRender = () => {
      if (frameId === null) frameId = window.requestAnimationFrame(render)
    }

    const updateMouse = (event: PointerEvent) => {
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      if (x < 0 || y < 0 || x > width || y > height) {
        mouse.active = false
        mouse.initialized = false
        return
      }

      mouse.prevX = x
      mouse.prevY = y
      mouse.x = x
      mouse.y = y
      mouse.initialized = true
    }

    const handlePointerEnter = (event: PointerEvent) => {
      updateMouse(event)
      mouse.active = mouse.initialized
    }

    const handlePointerMove = (event: PointerEvent) => {
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      if (x < 0 || y < 0 || x > width || y > height) {
        mouse.active = false
        mouse.initialized = false
        return
      }

      if (!mouse.initialized || !mouse.active) {
        mouse.prevX = x
        mouse.prevY = y
        mouse.x = x
        mouse.y = y
        mouse.initialized = true
        mouse.active = true
        return
      }

      mouse.prevX = mouse.x
      mouse.prevY = mouse.y
      mouse.x = x
      mouse.y = y
      if (triggerSegment()) scheduleRender()
    }

    const handlePointerLeave = () => {
      mouse.active = false
      mouse.initialized = false
    }

    const handlePointerUp = () => {
      mouse.active = false
    }

    const resize = () => {
      bounds = canvas.getBoundingClientRect()
      width = bounds.width
      height = bounds.height
      pixelRatio = window.devicePixelRatio || 1
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      particles = createParticleBuffers(width, height)
      movingParticleCount = 0
      if (!hasAnimatedInitialBuild) {
        let minX = width
        let maxX = 0
        for (let i = 0; i < particles.count; i++) {
          minX = Math.min(minX, particles.homeX[i])
          maxX = Math.max(maxX, particles.homeX[i])
        }

        const span = Math.max(1, maxX - minX)
        for (let i = 0; i < particles.count; i++) {
          particles.x[i] += width * 0.08
          particles.y[i] += ((i % 7) - 3) * 4
          particles.age[i] = -((particles.homeX[i] - minX) / span) * CONFIG.BUILD_STAGGER
          particles.state[i] = STATE_BUILDING
        }
        movingParticleCount = particles.count
        hasAnimatedInitialBuild = true
      }
      drawPending = true
      scheduleRender()
    }

    requestFrameRef.current = scheduleRender
    resize()
    window.addEventListener('pointerenter', handlePointerEnter)
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerleave', handlePointerLeave)
    window.addEventListener('pointerdown', handlePointerEnter)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('resize', resize)

    return () => {
      requestFrameRef.current = () => {}
      if (frameId !== null) window.cancelAnimationFrame(frameId)
      window.removeEventListener('pointerenter', handlePointerEnter)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerleave', handlePointerLeave)
      window.removeEventListener('pointerdown', handlePointerEnter)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full pointer-events-none"
      aria-hidden="true"
    />
  )
}
