import { motion, AnimatePresence } from 'framer-motion'
import type { CSSProperties } from 'react'

/**
 * BlurText — reveals text with a blur-to-sharp stagger animation.
 * Lines animate in sequence with controlled delays.
 */
export function BlurText({
  text,
  className = '',
  delay = 0,
  duration = 0.7,
  splitBy = '\n',
  style,
}: {
  text: string
  className?: string
  delay?: number
  duration?: number
  splitBy?: string
  style?: CSSProperties
}) {
  const lines = text.split(splitBy)
  return (
    <span className={`inline-flex flex-col gap-1 ${className}`} aria-label={text} style={style}>
      <AnimatePresence>
        {lines.map((line, li) => (
          <motion.span
            key={li}
            initial={{ filter: 'blur(12px)', opacity: 0, y: 12 }}
            animate={{ filter: 'blur(0px)', opacity: 1, y: 0 }}
            transition={{
              duration,
              delay: delay + li * 0.12,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{ display: 'block', whiteSpace: 'pre-wrap' }}
          >
            {line}
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  )
}

/**
 * SplitText — splits a string into words and animates each individually.
 */
export function SplitText({
  text,
  className = '',
  delay = 0,
  duration = 0.6,
}: {
  text: string
  className?: string
  delay?: number
  duration?: number
}) {
  const words = text.split(' ')
  return (
    <span className={className}>
      {words.map((w, i) => (
        <motion.span
          key={i}
          inline-block="true"
          initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration,
            delay: delay + i * 0.055,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{ marginRight: '0.25em', display: 'inline-block' }}
        >
          {w}
        </motion.span>
      ))}
    </span>
  )
}
