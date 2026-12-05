import { AnimatePresence, motion } from 'framer-motion'

/**
 * AnimatedList — staggered fade-slide reveal for a list of items.
 */
export function AnimatedList<T>({
  items,
  render,
  className = '',
  staggerDelay = 0.07,
  initialDelay = 0,
}: {
  items: T[]
  render: (item: T, index: number) => React.ReactNode
  className?: string
  staggerDelay?: number
  initialDelay?: number
}) {
  return (
    <AnimatePresence>
      <div className={className}>
        {items.map((item, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{
              duration: 0.4,
              delay: initialDelay + i * staggerDelay,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {render(item, i)}
          </motion.div>
        ))}
      </div>
    </AnimatePresence>
  )
}
