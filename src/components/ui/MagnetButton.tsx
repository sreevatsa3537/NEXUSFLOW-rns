import { useRef } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'

interface MagnetButtonProps {
  children: React.ReactNode
  onClick?: () => void
  className?: string
}

export function MagnetButton({ children, onClick, className = '' }: MagnetButtonProps) {
  const ref = useRef<HTMLDivElement>(null)
  const bounds = useRef<DOMRect | null>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const springX = useSpring(x, { stiffness: 200, damping: 20 })
  const springY = useSpring(y, { stiffness: 200, damping: 20 })

  const handlePointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return
    bounds.current = ref.current?.getBoundingClientRect() ?? null
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = bounds.current
    if (event.pointerType !== 'mouse' || !rect) return
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    x.set((event.clientX - cx) * 0.28)
    y.set((event.clientY - cy) * 0.28)
  }
  const handlePointerLeave = () => {
    bounds.current = null
    x.set(0)
    y.set(0)
  }

  return (
    <motion.div
      ref={ref}
      style={{ x: springX, y: springY }}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      className={className}
    >
      {children}
    </motion.div>
  )
}
