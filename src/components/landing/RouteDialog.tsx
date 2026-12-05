import { useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, MapPin } from 'lucide-react'
import { CITY_INTERSECTIONS } from '../../engine/presets'
import { Button } from '../ui/button'

interface RouteDialogProps {
  onSubmit: (start: string, destination: string) => void
  onTransitionComplete: () => void
  onCancel: () => void
}

const DEBRIS = Array.from({ length: 56 }, (_, index) => ({
  left: `${(index % 8) * 12 + (index % 3) * 2}%`,
  top: `${Math.floor(index / 8) * 14 + (index % 2) * 4}%`,
  x: ((index * 47) % 220) - 110,
  y: ((index * 61) % 190) - 95,
  rotate: ((index * 29) % 180) - 90,
  delay: ((index * 17) % 260) / 1000,
  color: ['#00F0FF', '#38BDF8', '#10B981', '#F59E0B'][index % 4],
}))

export function RouteDialog({
  onSubmit,
  onTransitionComplete,
  onCancel,
}: RouteDialogProps) {
  const [start, setStart] = useState('')
  const [destination, setDestination] = useState('')
  const [isDissolving, setIsDissolving] = useState(false)
  const canSubmit = Boolean(start && destination && start !== destination && !isDissolving)

  useEffect(() => {
    if (!isDissolving) return
    const timer = window.setTimeout(onTransitionComplete, 1000)
    return () => window.clearTimeout(timer)
  }, [isDissolving, onTransitionComplete])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    setIsDissolving(true)
    onSubmit(start, destination)
  }

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#03070dcc] px-4 py-8 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      onClick={event => {
        if (event.target === event.currentTarget && !isDissolving) onCancel()
      }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-dialog-title"
        className="glass relative w-full max-w-lg overflow-hidden rounded-3xl p-6 shadow-2xl sm:p-8"
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{
          opacity: isDissolving ? 0 : 1,
          y: isDissolving ? -18 : 0,
          scale: isDissolving ? 0.94 : 1,
          filter: isDissolving ? 'blur(10px)' : 'blur(0px)',
        }}
        transition={{ duration: isDissolving ? 0.42 : 0.35, ease: [0.16, 1, 0.3, 1] }}
        onClick={event => event.stopPropagation()}
      >
        <div className="mb-7">
          <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-300">
            <MapPin size={22} />
          </div>
          <p className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-cyan-300">
            Plan your journey
          </p>
          <h2 id="route-dialog-title" className="text-2xl font-semibold text-slate-100 sm:text-3xl">
            Where are we going?
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Choose a starting point and destination to build your city route.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={isDissolving ? 'pointer-events-none' : ''}>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="grid gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              Source
              <select
                autoFocus
                required
                value={start}
                onChange={event => setStart(event.target.value)}
                className="form-select"
                disabled={isDissolving}
              >
                <option value="">Choose a source</option>
                {CITY_INTERSECTIONS.map(node => (
                  <option key={node.id} value={node.id}>{node.name}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              Destination
              <select
                required
                value={destination}
                onChange={event => setDestination(event.target.value)}
                className="form-select"
                disabled={isDissolving}
              >
                <option value="">Choose a destination</option>
                {CITY_INTERSECTIONS.map(node => (
                  <option key={node.id} value={node.id} disabled={node.id === start}>
                    {node.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {start && destination && start === destination && (
            <p className="mt-3 text-sm text-rose-300" role="alert">
              Choose two different intersections for your route.
            </p>
          )}
          <div className="mt-8 flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Button
              variant="outline"
              size="lg"
              type="button"
              onClick={onCancel}
              disabled={isDissolving}
            >
              Cancel
            </Button>
            <Button variant="default" size="lg" type="submit" disabled={!canSubmit} className="gap-2">
              Build route <ArrowRight size={17} />
            </Button>
          </div>
        </form>

        <AnimatePresence>
          {isDissolving && (
            <div className="pointer-events-none absolute inset-0">
              {DEBRIS.map((piece, index) => (
                <motion.span
                  key={index}
                  className="absolute size-1.5 rounded-sm shadow-[0_0_12px_currentColor]"
                  style={{ left: piece.left, top: piece.top, color: piece.color, backgroundColor: piece.color }}
                  initial={{ opacity: 0, scale: 0.2 }}
                  animate={{
                    opacity: [0, 1, 0],
                    x: piece.x,
                    y: piece.y,
                    rotate: piece.rotate,
                    scale: [0.2, 1, 0],
                  }}
                  transition={{ duration: 0.72, delay: piece.delay, ease: 'easeOut' }}
                />
              ))}
            </div>
          )}
        </AnimatePresence>
      </motion.section>
    </motion.div>
  )
}
