import { AnimatePresence, motion } from 'framer-motion'
import { MagnetButton } from '../ui/MagnetButton'

interface HeroProps {
  onLaunch: () => void
  isLaunching: boolean
}

export function Hero({ onLaunch, isLaunching }: HeroProps) {
  const label = isLaunching ? 'BUILDING...' : 'PLAN A ROUTE'

  return (
    <section className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <h1 className="sr-only">NEXUSFLOW</h1>
      <div
        className="pointer-events-none absolute left-1/2 top-[44%] h-[min(90vw,760px)] w-[min(90vw,760px)] -translate-x-1/2 -translate-y-1/2"
        style={{
          background: 'radial-gradient(circle, rgba(0,240,255,0.07) 0%, transparent 70%)',
        }}
      />

      <MagnetButton
        onClick={onLaunch}
        className="pointer-events-auto absolute left-1/2 top-[72%] -translate-x-1/2"
      >
        <motion.button
          type="button"
          disabled={isLaunching}
          aria-label={isLaunching ? 'Building NEXUSFLOW' : 'Plan a Route'}
          whileHover={{ x: 4, scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          className="group flex min-h-12 items-center gap-3 whitespace-nowrap bg-transparent px-3 py-2 font-mono text-sm font-medium tracking-[0.24em] text-cyan-100 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300 disabled:cursor-wait disabled:opacity-80 sm:text-base"
        >
          <motion.span
            aria-hidden="true"
            className="text-xl text-cyan-300"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.25 }}
          >
            —
          </motion.span>
          <AnimatePresence mode="wait">
            <motion.span
              key={label}
              aria-hidden="true"
              className="inline-flex"
              initial="hidden"
              animate="visible"
              exit={{ opacity: 0, y: -4 }}
              variants={{
                hidden: {},
                visible: {},
              }}
            >
              {label.split('').map((character, index) => (
                <motion.span
                  key={`${label}-${index}`}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, delay: index * 0.045 }}
                >
                  {character === ' ' ? '\u00a0' : character}
                </motion.span>
              ))}
            </motion.span>
          </AnimatePresence>
          <motion.span
            aria-hidden="true"
            className="h-[1.1em] w-px bg-cyan-300"
            animate={{ opacity: [1, 0, 1] }}
            transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
          />
        </motion.button>
      </MagnetButton>
    </section>
  )
}
