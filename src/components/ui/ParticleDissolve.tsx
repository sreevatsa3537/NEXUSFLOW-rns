import { useEffect, useRef } from 'react'

interface ParticleDissolveProps {
  targetElement: HTMLElement
  onComplete: () => void
  duration?: number
}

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
  releaseU: Float32Array
  released: Uint8Array
  life: Float32Array
  maxLife: Float32Array
  colorIdx: Uint8Array
  seed: Float32Array
  isGlow: Uint8Array
  palette: string[]
}

function buildDetailedPopupParticles(targetElement: HTMLElement): {
  rect: DOMRect
  particles: AirParticles
} {
  const rect = targetElement.getBoundingClientRect()
  const palette = [
    '#0d1829', // 0: deep glass body
    '#14243b', // 1: slate glass midtone
    '#1e3450', // 2: glass highlight
    '#00F0FF', // 3: neon cyan border/CTA
    '#38BDF8', // 4: sky glow
    '#10B981', // 5: emerald accent
    '#E2E8F0', // 6: crisp title/label text
    '#94A3B8', // 7: muted description text
    '#A5F3FC', // 8: bright cyan shimmer
  ]

  const xs: number[] = []
  const ys: number[] = []
  const vxs: number[] = []
  const vys: number[] = []
  const radii: number[] = []
  const releaseUs: number[] = []
  const maxLives: number[] = []
  const colorIdxs: number[] = []
  const seeds: number[] = []
  const isGlows: number[] = []

  const width = Math.max(1, rect.width)
  const height = Math.max(1, rect.height)

  const addParticle = (
    x: number,
    y: number,
    colorIndex: number,
    radius: number,
    glow: boolean,
    spreadFactor = 1,
  ) => {
    const nx = Math.max(0, Math.min(1, (x - rect.left) / width))
    const ny = Math.max(0, Math.min(1, (y - rect.top) / height))
    // Right-to-left coordinate (0 at right edge, 1 at left edge) matching CSS `to left` mask
    const u = 1 - nx
    const organicWave = Math.sin(ny * 5.8 + nx * 2.1) * 0.022
    const jitter = (Math.random() - 0.5) * 0.065

    // Gentle upward-right breeze detachment velocity
    const driftSpeed = (0.55 + Math.random() * 1.45) * spreadFactor
    const angle = -0.35 + (Math.random() - 0.5) * 0.95 // mostly rightward & slightly upward

    xs.push(x)
    ys.push(y)
    vxs.push(Math.cos(angle) * driftSpeed + 0.35)
    vys.push(Math.sin(angle) * driftSpeed - 0.45 - Math.random() * 0.45)
    radii.push(radius)
    releaseUs.push(u + organicWave + jitter)
    maxLives.push(0.56 + Math.random() * 0.42)
    colorIdxs.push(colorIndex)
    seeds.push(Math.random() * 100)
    isGlows.push(glow ? 1 : 0)
  }

  // 1. Sample real DOM sub-elements so text, buttons, chips, icons, and inputs turn into matching particles
  const detailSelectors = 'h2, p, label, button, select, [data-slot="badge"], [data-slot="separator"]'
  const children = targetElement.querySelectorAll<HTMLElement>(detailSelectors)

  children.forEach(el => {
    const r = el.getBoundingClientRect()
    if (r.width < 4 || r.height < 2) return
    const tag = el.tagName.toLowerCase()
    const isSubmitBtn = tag === 'button' && (el.getAttribute('type') === 'submit' || el.className.includes('star'))
    const isBadge = el.dataset.slot === 'badge'

    if (tag === 'h2') {
      const stepX = 4.2
      const stepY = 5.5
      for (let y = r.top + 3; y < r.bottom - 3; y += stepY) {
        for (let x = r.left + 2; x < r.left + r.width * 0.86; x += stepX) {
          addParticle(
            x + (Math.random() - 0.5) * 2.5,
            y + (Math.random() - 0.5) * 2.5,
            Math.random() < 0.78 ? 6 : 8,
            1.0 + Math.random() * 0.85,
            Math.random() < 0.2,
            1.05,
          )
        }
      }
    } else if (tag === 'p' || tag === 'label') {
      const stepX = 6.5
      const stepY = 7.5
      for (let y = r.top + 2; y < r.bottom - 2; y += stepY) {
        for (let x = r.left + 2; x < r.right - 4; x += stepX) {
          if (Math.random() < 0.32) continue
          addParticle(
            x + (Math.random() - 0.5) * 3,
            y + (Math.random() - 0.5) * 3,
            Math.random() < 0.72 ? 7 : 6,
            0.85 + Math.random() * 0.75,
            false,
            0.95,
          )
        }
      }
    } else if (isSubmitBtn || isBadge) {
      // Glowing outline + luminous cyan interior motes for primary CTA & badges
      const edgeStep = 4.5
      for (let x = r.left; x <= r.right; x += edgeStep) {
        addParticle(x, r.top + (Math.random() - 0.5) * 2, 3, 1.15 + Math.random() * 0.9, true, 1.18)
        addParticle(x, r.bottom + (Math.random() - 0.5) * 2, 3, 1.15 + Math.random() * 0.9, true, 1.18)
      }
      for (let y = r.top; y <= r.bottom; y += edgeStep) {
        addParticle(r.left, y, 4, 1.1 + Math.random() * 0.8, true, 1.15)
        addParticle(r.right, y, 4, 1.1 + Math.random() * 0.8, true, 1.15)
      }
      for (let y = r.top + 5; y < r.bottom - 5; y += 7.5) {
        for (let x = r.left + 6; x < r.right - 6; x += 8) {
          addParticle(
            x + (Math.random() - 0.5) * 3.5,
            y + (Math.random() - 0.5) * 3.5,
            isBadge ? (Math.random() < 0.5 ? 5 : 3) : (Math.random() < 0.6 ? 8 : 3),
            0.95 + Math.random() * 0.85,
            true,
            1.1,
          )
        }
      }
    } else if (tag === 'button' || tag === 'select') {
      const edgeStep = 7.5
      for (let x = r.left; x <= r.right; x += edgeStep) {
        addParticle(x, r.top, 4, 0.95 + Math.random() * 0.7, false, 1.0)
        addParticle(x, r.bottom, 2, 0.95 + Math.random() * 0.7, false, 1.0)
      }
      for (let y = r.top + 6; y < r.bottom - 6; y += 9.5) {
        for (let x = r.left + 6; x < r.right - 6; x += 10) {
          addParticle(
            x + (Math.random() - 0.5) * 4,
            y + (Math.random() - 0.5) * 4,
            Math.random() < 0.65 ? 2 : 7,
            0.95 + Math.random() * 0.8,
            false,
            0.95,
          )
        }
      }
    } else {
      // Separator line
      for (let x = r.left; x <= r.right; x += 6) {
        addParticle(x, r.top, 4, 0.9, false, 1.0)
      }
    }
  })

  // 2. Crisp glowing perimeter border of the modal card itself
  const borderStep = 4.2
  for (let x = rect.left + 12; x <= rect.right - 12; x += borderStep) {
    addParticle(x, rect.top + (Math.random() - 0.5) * 2.5, Math.random() < 0.7 ? 3 : 4, 1.15 + Math.random() * 0.95, true, 1.12)
    addParticle(x, rect.bottom + (Math.random() - 0.5) * 2.5, Math.random() < 0.7 ? 4 : 3, 1.15 + Math.random() * 0.95, true, 1.12)
  }
  for (let y = rect.top + 12; y <= rect.bottom - 12; y += borderStep) {
    addParticle(rect.left + (Math.random() - 0.5) * 2.5, y, 3, 1.1 + Math.random() * 0.9, true, 1.1)
    addParticle(rect.right + (Math.random() - 0.5) * 2.5, y, 3, 1.1 + Math.random() * 0.9, true, 1.1)
  }

  // 3. Dense dark-glass & subtle mist interior particles so the entire solid card visibly vaporizes
  const bodyStep = Math.max(9.5, Math.min(12.5, Math.sqrt((width * height) / 1050)))
  for (let y = rect.top + 6; y < rect.bottom - 6; y += bodyStep) {
    for (let x = rect.left + 6; x < rect.right - 6; x += bodyStep) {
      const roll = Math.random()
      const colorIdx = roll < 0.42 ? 0 : roll < 0.74 ? 1 : roll < 0.9 ? 2 : roll < 0.96 ? 4 : 3
      addParticle(
        x + (Math.random() - 0.5) * bodyStep * 0.85,
        y + (Math.random() - 0.5) * bodyStep * 0.85,
        colorIdx,
        1.1 + Math.random() * 1.25,
        colorIdx === 3,
        0.92,
      )
    }
  }

  const count = xs.length
  return {
    rect,
    particles: {
      count,
      x: new Float32Array(xs),
      y: new Float32Array(ys),
      vx: new Float32Array(vxs),
      vy: new Float32Array(vys),
      radius: new Float32Array(radii),
      alpha: new Float32Array(count),
      releaseU: new Float32Array(releaseUs),
      released: new Uint8Array(count),
      life: new Float32Array(count),
      maxLife: new Float32Array(maxLives),
      colorIdx: new Uint8Array(colorIdxs),
      seed: new Float32Array(seeds),
      isGlow: new Uint8Array(isGlows),
      palette,
    },
  }
}

export function ParticleDissolve({
  targetElement,
  onComplete,
  duration = 1280,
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

    const { rect, particles } = buildDetailedPopupParticles(targetElement)
    const startTime = performance.now()
    const sweepDuration = duration * 0.62
    let prevTime = startTime
    let accumulator = 0
    let frameId = 0
    let finished = false
    let currentFront = -0.14

    const applyMask = (front: number) => {
      const p0 = Math.max(0, Math.min(100, (front - 0.08) * 100))
      const p1 = Math.max(0, Math.min(100, front * 100))
      const p2 = Math.max(0, Math.min(100, (front + 0.14) * 100))
      const mask = p0 >= 100
        ? 'linear-gradient(to left, transparent 0%, transparent 100%)'
        : `linear-gradient(to left, transparent ${p0.toFixed(2)}%, rgba(0, 0, 0, 0.48) ${p1.toFixed(2)}%, black ${p2.toFixed(2)}%)`
      targetElement.style.maskImage = mask
      targetElement.style.webkitMaskImage = mask
    }

    applyMask(currentFront)

    const stepPhysics = (front: number) => {
      for (let i = 0; i < particles.count; i++) {
        if (!particles.released[i]) {
          if (front >= particles.releaseU[i]) {
            particles.released[i] = 1
            particles.alpha[i] = 1
          } else {
            continue
          }
        }

        particles.life[i] += FIXED_DT
        const t = particles.life[i] / particles.maxLife[i]
        if (t >= 1) {
          particles.alpha[i] = 0
          continue
        }

        // Smooth curling air-current physics: fine mist rises and drifts organically into air
        const phase = particles.life[i] * 3.8 + particles.seed[i]
        const curlX = Math.sin(phase) * 0.055 + Math.cos(phase * 0.43) * 0.028
        const curlY = Math.cos(phase * 0.82) * 0.048 - 0.038
        particles.vx[i] = (particles.vx[i] + curlX + 0.022) * 0.986
        particles.vy[i] = (particles.vy[i] + curlY) * 0.985
        particles.x[i] += particles.vx[i]
        particles.y[i] += particles.vy[i]

        // Soft bell fade-in on detachment, then smooth evaporative fade-out
        const fadeIn = Math.min(1, t * 7.5)
        const fadeOut = Math.pow(1 - t, 1.55)
        particles.alpha[i] = fadeIn * fadeOut
      }
    }

    const draw = (front: number) => {
      ctx.clearRect(0, 0, width, height)

      // Delicate luminous mist seam right along the eroding edge of the popup
      if (front > -0.05 && front < 1.06) {
        const seamX = rect.right - front * rect.width
        const edgeFade = Math.sin(Math.max(0, Math.min(1, (front + 0.05) / 1.11)) * Math.PI)
        const seamGrad = ctx.createLinearGradient(seamX - 24, 0, seamX + 26, 0)
        seamGrad.addColorStop(0, 'rgba(0, 240, 255, 0)')
        seamGrad.addColorStop(0.5, `rgba(56, 224, 255, ${(0.16 * edgeFade).toFixed(3)})`)
        seamGrad.addColorStop(1, 'rgba(0, 240, 255, 0)')
        ctx.fillStyle = seamGrad
        ctx.fillRect(seamX - 24, rect.top + 8, 50, Math.max(0, rect.height - 16))
      }

      for (let i = 0; i < particles.count; i++) {
        if (!particles.released[i]) continue
        const alpha = particles.alpha[i]
        if (alpha <= 0.01) continue

        const lifeT = Math.min(1, particles.life[i] / particles.maxLife[i])
        const r = particles.radius[i] * (1 - lifeT * 0.5)
        if (r <= 0.15) continue

        ctx.globalAlpha = alpha
        // Brief bright cyan flash right as solid edge vaporizes, settling to each detail's true color
        if (lifeT < 0.14 && particles.isGlow[i]) {
          ctx.fillStyle = '#A5F3FC'
        } else {
          ctx.fillStyle = particles.palette[particles.colorIdx[i]]
        }

        ctx.beginPath()
        ctx.arc(particles.x[i], particles.y[i], r, 0, TWO_PI)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const render = (now: number) => {
      const elapsed = now - startTime
      const dt = Math.min((now - prevTime) / 1000, 0.06)
      prevTime = now

      const rawSweep = Math.min(1, elapsed / sweepDuration)
      // Smooth S-curve erosion wave across the card
      const easedSweep = rawSweep < 0.5
        ? 2 * rawSweep * rawSweep
        : 1 - Math.pow(-2 * rawSweep + 2, 2) / 2
      currentFront = -0.14 + easedSweep * 1.36
      applyMask(currentFront)

      accumulator += dt
      while (accumulator >= FIXED_DT) {
        stepPhysics(currentFront)
        accumulator -= FIXED_DT
      }

      draw(currentFront)

      if (elapsed >= duration) {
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
      targetElement.style.maskImage = ''
      targetElement.style.webkitMaskImage = ''
    }
  }, [targetElement, duration])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[120] h-full w-full"
      aria-hidden="true"
    />
  )
}
