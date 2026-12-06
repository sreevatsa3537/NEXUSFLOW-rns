import { useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, MapPin, Navigation, Sparkles } from 'lucide-react'
import { CITY_INTERSECTIONS } from '../../engine/presets'
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import { Card } from '../ui/card'
import { Separator } from '../ui/separator'
import { StarBorder } from '../ui/StarBorder'
import { ShinyText } from '../ui/ShinyText'

interface RouteDialogProps {
  onSubmit: (start: string, destination: string) => void
  onTransitionComplete: () => void
  onCancel: () => void
}

const QUICK_ROUTES = [
  { label: 'Hub → Hospital', start: 'central-hub', destination: 'city-hospital' },
  { label: 'Metro → Tech Park', start: 'metro-station', destination: 'tech-park' },
  { label: 'University → Harbor', start: 'university-sq', destination: 'harbor-bridge' },
] as const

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
    const timer = window.setTimeout(onTransitionComplete, 950)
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
        className="relative w-full max-w-lg"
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
        <Card className="relative overflow-hidden rounded-3xl border-cyan-400/20 bg-[#0a1220]/90 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:p-8">
          <div className="mb-2 flex items-start justify-between gap-4">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-300 shadow-[0_0_24px_rgba(0,240,255,0.16)]">
              <MapPin size={22} />
            </div>
            <Badge variant="glow">
              <Navigation className="size-3" />
              Dijkstra Planner
            </Badge>
          </div>

          <div className="mb-2">
            <h2 id="route-dialog-title" className="text-2xl font-semibold text-slate-100 sm:text-3xl">
              Where are we going?
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Select a starting intersection and destination, or tap a preset corridor below.
            </p>
          </div>

          {/* Quick preset corridors */}
          <div className="flex flex-wrap gap-2">
            {QUICK_ROUTES.map(preset => {
              const active = start === preset.start && destination === preset.destination
              return (
                <Button
                  key={preset.label}
                  variant={active ? 'secondary' : 'outline'}
                  size="sm"
                  disabled={isDissolving}
                  onClick={() => {
                    setStart(preset.start)
                    setDestination(preset.destination)
                  }}
                  className={active ? 'border border-cyan-400/40 font-mono text-[11px]' : 'font-mono text-[11px]'}
                >
                  <Sparkles className="size-3" />
                  {preset.label}
                </Button>
              )
            })}
          </div>

          <Separator className="my-1" />

          <form onSubmit={handleSubmit} className={isDissolving ? 'pointer-events-none' : ''}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-400">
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
              <label className="grid gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-400">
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

            <div className="mt-7 flex flex-col-reverse items-stretch justify-end gap-3 sm:flex-row sm:items-center">
              <Button
                variant="outline"
                size="lg"
                type="button"
                onClick={onCancel}
                disabled={isDissolving}
              >
                Cancel
              </Button>
              <StarBorder
                type="submit"
                disabled={!canSubmit}
                color="#00F0FF"
                speed="3.8s"
                innerClassName="h-12 px-6 py-0"
              >
                <ShinyText
                  text="BUILD ROUTE"
                  speed={3}
                  className="font-mono text-xs font-semibold tracking-[0.18em] sm:text-sm"
                />
                <ArrowRight size={16} className="text-cyan-300" />
              </StarBorder>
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
        </Card>
      </motion.section>
    </motion.div>
  )
}
