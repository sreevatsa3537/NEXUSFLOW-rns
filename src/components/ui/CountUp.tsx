import { useEffect, useRef, useState } from 'react'
import { motion, useInView } from 'framer-motion'

interface CountUpProps {
  to: number
  decimals?: number
  suffix?: string
  prefix?: string
  duration?: number
  className?: string
}

export function CountUp({
  to, decimals = 0, suffix = '', prefix = '',
  duration = 1800, className = '',
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const [val, setVal] = useState(0)

  useEffect(() => {
    if (!inView) return
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1)
      // ease-out cubic
      const ease = 1 - Math.pow(1 - progress, 3)
      setVal(ease * to)
      if (progress < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, [inView, to, duration])

  return (
    <motion.span
      ref={ref}
      className={className}
      style={{ fontFamily: 'var(--f-mono)' }}
    >
      {prefix}{val.toFixed(decimals)}{suffix}
    </motion.span>
  )
}
