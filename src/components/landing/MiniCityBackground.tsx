import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'

interface AmbientDot {
  id: string
  cx: number
  cy: number
  toX: number
  toY: number
  duration: number
  delay: number
  color: string
  size: number
}

const DOT_PALETTE = ['#00F0FF', '#10B981', '#F59E0B', '#38BDF8']

function genDots(count: number, nodes: { x: number; y: number }[]): AmbientDot[] {
  const dots: AmbientDot[] = []
  for (let i = 0; i < count; i++) {
    const from = nodes[Math.floor(Math.random() * nodes.length)]
    const to = nodes[Math.floor(Math.random() * nodes.length)]
    if (from === to) continue
    dots.push({
      id: `dot-${i}`,
      cx: from.x, cy: from.y,
      toX: to.x, toY: to.y,
      duration: 3 + Math.random() * 5,
      delay: Math.random() * 8,
      color: DOT_PALETTE[Math.floor(Math.random() * DOT_PALETTE.length)],
      size: 1.5 + Math.random() * 2,
    })
  }
  return dots
}

export function MiniCityBackground() {
  const nodePositions = [
    { x: 48, y: 50 }, { x: 28, y: 22 }, { x: 72, y: 18 },
    { x: 18, y: 50 }, { x: 82, y: 65 }, { x: 15, y: 76 },
    { x: 38, y: 35 }, { x: 22, y: 30 }, { x: 65, y: 28 },
    { x: 58, y: 80 }, { x: 30, y: 85 }, { x: 88, y: 42 },
  ]

  const dots = useRef(genDots(22, nodePositions))
  const timer = useRef(0)

  // Regenerate dots periodically for continuous ambient motion
  useEffect(() => {
    const id = setInterval(() => {
      dots.current = genDots(22, nodePositions)
      timer.current++
    }, 6000)
    return () => clearInterval(id)
  }, [])

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full opacity-25"
      aria-hidden="true"
    >
      {/* Road lines */}
      {[
        ['18,50 48,50'], ['48,50 38,35'], ['48,50 28,22'], ['48,50 88,42'],
        ['18,50 22,30'], ['18,50 15,76'], ['22,30 28,22'], ['22,30 38,35'],
        ['38,35 65,28'], ['65,28 48,50'], ['65,28 72,18'], ['72,18 48,50'],
        ['72,18 88,42'], ['88,42 58,80'], ['88,42 82,65'], ['82,65 58,80'],
        ['48,50 58,80'], ['58,80 30,85'], ['15,76 30,85'], ['48,50 30,85'],
        ['15,76 30,85'],
      ].map((pts, i) => (
        <polyline
          key={i}
          points={pts[0]}
          fill="none"
          stroke="rgba(0,240,255,0.25)"
          strokeWidth="0.3"
          strokeDasharray="1.5 1.5"
          style={{
            animationName: 'road-flow',
            animationDuration: `${2 + (i % 3)}s`,
            animationTimingFunction: 'linear',
            animationIterationCount: 'infinite',
          }}
        />
      ))}

      {/* Nodes */}
      {nodePositions.map((n, i) => (
        <circle key={i} cx={n.x} cy={n.y} r="0.8" fill="rgba(0,240,255,0.5)" />
      ))}

      {/* Animated ambient dots — using static positioning with CSS animation */}
      {dots.current.map((d) => (
        <circle
          key={d.id}
          r={d.size}
          fill={d.color}
          opacity="0.7"
        >
          <animateMotion
            dur={`${d.duration}s`}
            begin={`${d.delay}s`}
            repeatCount="indefinite"
            path={`M${d.cx},${d.cy} L${d.toX},${d.toY}`}
          />
          <animate
            attributeName="opacity"
            values="0;0.8;0.8;0"
            keyTimes="0;0.1;0.9;1"
            dur={`${d.duration}s`}
            begin={`${d.delay}s`}
            repeatCount="indefinite"
          />
        </circle>
      ))}
    </svg>
  )
}
