import { useEffect, useRef } from 'react'

interface ParticleDissolveProps {
  rect: DOMRect
  onComplete: () => void
  duration?: number
}

const COLORS = ['#00F0FF', '#38BDF8', '#10B981', '#7DD3FC', '#E2E8F0']
const TWO_PI = Math.PI * 2
const FIXED_DT = 1 / 60

interface AirParticles {
  count: number
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  radius: Float32Array
  alpha: Float32Array
  delay: Float32Array
  life: Float32Array
  maxLife: Float32Array
  color: Uint8Array
  seed: Float32Array
}

function buildPopupParticles(rect: DOMRect): AirParticles {
  const xs: number[] = []
  const ys: number[] = []
  const vxs: number[] = []
  const vys: number[] = []
  const radii: number[] = []
  const delays: number[] = []
  const maxLives: number[] = []
  const colors: number[] = []
  const seeds: number[] = []

  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2

  const pushParticle = (x: number, y: number, isEdge: boolean) => {
    const dx = x - cx
    const dy = y - cy
    const dist = Math.hypot(dx, dy) || 1
    const nx = dx / dist
    const ny = dy / dist
    const jitterAngle = Math.random() * TWO_PI
    const speed = (isEdge ? 1.1 : 0.75) + Math.random() * 2.1

    // Left-to-right + slight bottom-to-top breeze wave across the popup
    const normX = Math.max(0, Math.min(1, (x - rect.left) / Math.max(1, rect.width)))
    const normY = Math.max(0, Math.min(1, (y - rect.top) / Math.max(1, rect.height)))
    const waveDelay = normX * 0.2 + (1 - normY) * 0.08 + Math.random() * 0.08

    xs.push(x)
    ys.push(y)
    vxs.push(nx * speed * 0.75 + Math.cos(jitterAngle) * 0.9 + 0.55)
    vys.push(ny * speed * 0.65 + Math.sin(jitterAngle) * 0.7 - 0.95 - Math.random() * 0.8)
    radii.push(isEdge ? 1.2 + Math.random() * 1.15 : 0.95 + Math.random() * 1.1)
    delays.push(waveDelay)
    maxLives.push(0.62 + Math.random() * 0.36)
    colors.push(isEdge && Math.random() < 0.65 ? 0 : Math.floor(Math.random() * COLORS.length))
    seeds.push(Math.random() * 100)
  }

  // Dense glowing perimeter particles along the popup card frame
  const perimeterStep = 5.5
  for (let x = rect.left; x <= rect.right; x += perimeterStep) {
    pushParticle(x, rect.top + (Math.random() - 0.5) * 3, true)
    pushParticle(x, rect.bottom + (Math.random() - 0.5) * 3, true)
  }
  for (let y = rect.top; y <= rect.bottom; y += perimeterStep) {
    pushParticle(rect.left + (Math.random() - 0.5) * 3, y, true)
    pushParticle(rect.right + (Math.random() - 0.5) * 3, y, true)
  }

  // Interior surface particles so the entire window vaporizes into drifting air
  const gridStep = Math.max(11, Math.min(15, Math.sqrt((rect.width * rect.height) / 680)))
  for (let y = rect.top + 8; y < rect.bottom - 8; y += gridStep) {
    for (let x = rect.left + 8; x < rect.right - 8; x += gridStep) {
      pushParticle(
        x + (Math.random() - 0.5) * gridStep * 0.7,
        y + (Math.random() - 0.5) * gridStep * 0.7,
        false,
      )
    }
  }

  const count = xs.length
  return {
    count,
    x: new Float32Array(xs),
    y: new Float32Array(ys),
    vx: new Float32Array(vxs),
    vy: new Float32Array(vys),
    radius: new Float32Array(radii),
    alpha: new Float32Array(count).fill(1),
    delay: new Float32Array(delays),
    life: new Float32Array(count),
    maxLife: new Float32Array(maxLives),
    color: new Uint8Array(colors),
    seed: new Float32Array(seeds),
  }
}

export function ParticleDissolve({
  rect,
  onComplete,
  duration = 1020,
}: ParticleDissolveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const particles = buildPopupParticles(rect)
    const startTime = performance.now()
    let prevTime = startTime
    let accumulator = 0
    let frameId = 0
    let finished = false

    const step = () => {
      for (let i = 0; i < particles.count; i++) {
        if (particles.delay[i] > 0) {
          particles.delay[i] -= FIXED_DT
          continue
        }

        particles.life[i] += FIXED_DT
        const t = particles.life[i] / particles.maxLife[i]
        if (t >= 1) {
          particles.alpha[i] = 0
          continue
        }

        // Air current turbulence + soft drag + upward evaporation matching CityModel.tsx
        const phase = particles.life[i] * 3.4 + particles.seed[i]
        particles.vx[i] += Math.sin(phase) * 0.048 + 0.018
        particles.vy[i] += Math.cos(phase * 0.77) * 0.042 - 0.032
        particles.vx[i] *= 0.982
        particles.vy[i] *= 0.982
        particles.x[i] += particles.vx[i]
        particles.y[i] += particles.vy[i]
        particles.alpha[i] = Math.max(0, 1 - t * t)
      }
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      for (let i = 0; i < particles.count; i++) {
        const alpha = particles.alpha[i]
        if (alpha <= 0.01) continue
        const lifeT = Math.min(1, particles.life[i] / particles.maxLife[i])
        const r = particles.radius[i] * (1 - lifeT * 0.55)
        if (r <= 0.15) continue

        ctx.globalAlpha = particles.delay[i] > 0 ? 0.85 : alpha
        ctx.fillStyle = COLORS[particles.color[i]]
        ctx.beginPath()
        ctx.arc(particles.x[i], particles.y[i], r, 0, TWO_PI)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const render = (now: number) => {
      const dt = Math.min((now - prevTime) / 1000, 0.06)
      prevTime = now
      accumulator += dt

      while (accumulator >= FIXED_DT) {
        step()
        accumulator -= FIXED_DT
      }

      draw()

      if (now - startTime >= duration) {
        if (!finished) {
          finished = true
          onCompleteRef.current()
        }
        return
      }
      frameId = window.requestAnimationFrame(render)
    }

    frameId = window.requestAnimationFrame(render)
    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [rect, duration])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[120] h-full w-full"
      aria-hidden="true"
    />
  )
}
