import { useRef, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, MapPin, Navigation, Sparkles } from 'lucide-react'
import { CITY_INTERSECTIONS } from '../../engine/presets'
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import { Card } from '../ui/card'
import { Separator } from '../ui/separator'
import { StarBorder } from '../ui/StarBorder'
import { ShinyText } from '../ui/ShinyText'
import { ParticleDissolve } from '../ui/ParticleDissolve'

interface RouteDialogProps {
  mode?: 'initial' | 'next-stop'
  initialStart?: string
  arrivedLocationName?: string
  onSubmit: (start: string, destination: string) => void
  onTransitionComplete: () => void
  onCancel: () => void
}

const INITIAL_QUICK_ROUTES = [
  { label: 'Hub → Hospital', start: 'central-hub', destination: 'city-hospital' },
  { label: 'Metro → Tech Park', start: 'metro-station', destination: 'tech-park' },
  { label: 'University → Harbor', start: 'university-sq', destination: 'harbor-bridge' },
] as const

export function RouteDialog({
  mode = 'initial',
  initialStart = '',
  arrivedLocationName,
  onSubmit,
  onTransitionComplete,
  onCancel,
}: RouteDialogProps) {
  const isNextStop = mode === 'next-stop'
  const [start, setStart] = useState(initialStart)
  const [destination, setDestination] = useState('')
  const [dissolveTarget, setDissolveTarget] = useState<HTMLElement | null>(null)
  const cardWrapperRef = useRef<HTMLDivElement>(null)
  const isDissolving = dissolveTarget !== null
  const canSubmit = Boolean(start && destination && start !== destination && !isDissolving)

  const nextStopSuggestions = CITY_INTERSECTIONS.filter(node => node.id !== start).slice(0, 4)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    const targetEl = cardWrapperRef.current
    onSubmit(start, destination)
    if (targetEl) {
      setDissolveTarget(targetEl)
    } else {
      onTransitionComplete()
    }
  }

  return (
    <>
      <motion.div
        className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-8"
        initial={{ opacity: 0, backgroundColor: 'rgba(3, 7, 13, 0.78)', backdropFilter: 'blur(12px)' }}
        animate={{
          opacity: 1,
          backgroundColor: isDissolving ? 'rgba(3, 7, 13, 0)' : 'rgba(3, 7, 13, 0.78)',
          backdropFilter: isDissolving ? 'blur(0px)' : 'blur(12px)',
        }}
        exit={{ opacity: 0, transition: { duration: 0.25 } }}
        transition={{
          duration: isDissolving ? 1.05 : 0.3,
          delay: isDissolving ? 0.12 : 0,
          ease: [0.16, 1, 0.3, 1],
        }}
        onClick={event => {
          if (event.target === event.currentTarget && !isDissolving) onCancel()
        }}
      >
        {/* Keep the modal crisp and stationary while the synchronized evaporation mask eats across it */}
        <motion.section
          role="dialog"
          aria-modal="true"
          aria-labelledby="route-dialog-title"
          className="relative w-full max-w-lg"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          onClick={event => event.stopPropagation()}
        >
          <div ref={cardWrapperRef} className="will-change-[mask-image]">
            <Card className="relative overflow-hidden rounded-3xl border-cyan-400/25 bg-[#0a1220]/90 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.68)] sm:p-8">
              <div className="mb-2 flex items-start justify-between gap-4">
                <div className="flex size-12 items-center justify-center rounded-2xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-300 shadow-[0_0_24px_rgba(0,240,255,0.16)]">
                  {isNextStop ? <CheckCircle2 size={22} className="text-emerald-300" /> : <MapPin size={22} />}
                </div>
                <Badge variant="glow">
                  <Navigation className="size-3" />
                  {isNextStop ? 'Destination Reached' : 'Dijkstra Planner'}
                </Badge>
              </div>

              <div className="mb-2">
                <h2 id="route-dialog-title" className="text-2xl font-semibold text-slate-100 sm:text-3xl">
                  {isNextStop ? 'Where to next?' : 'Where are we going?'}
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-slate-400">
                  {isNextStop
                    ? `Safely parked at ${arrivedLocationName ?? 'your stop'}. Choose your next destination to continue driving.`
                    : 'Select a starting intersection and destination, or tap a preset corridor below.'}
                </p>
              </div>

              {/* Quick preset chips */}
              <div className="flex flex-wrap gap-2">
                {isNextStop
                  ? nextStopSuggestions.map(node => {
                      const active = destination === node.id
                      return (
                        <Button
                          key={node.id}
                          variant={active ? 'secondary' : 'outline'}
                          size="sm"
                          disabled={isDissolving}
                          onClick={() => setDestination(node.id)}
                          className={active ? 'border border-cyan-400/40 font-mono text-[11px]' : 'font-mono text-[11px]'}
                        >
                          <Sparkles className="size-3" />
                          {node.name}
                        </Button>
                      )
                    })
                  : INITIAL_QUICK_ROUTES.map(preset => {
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
                    {isNextStop ? 'Current Stop' : 'Source'}
                    <select
                      required
                      value={start}
                      onChange={event => {
                        const nextStart = event.target.value
                        setStart(nextStart)
                        if (nextStart === destination) setDestination('')
                      }}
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
                    {isNextStop ? 'Next Destination' : 'Destination'}
                    <select
                      autoFocus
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
                    {isNextStop ? 'Stay Parked' : 'Cancel'}
                  </Button>
                  <StarBorder
                    type="submit"
                    disabled={!canSubmit}
                    color="#00F0FF"
                    speed="3.8s"
                    innerClassName="h-12 px-6 py-0"
                  >
                    <ShinyText
                      text={isNextStop ? 'DRIVE NEXT' : 'BUILD ROUTE'}
                      speed={3}
                      className="font-mono text-xs font-semibold tracking-[0.18em] sm:text-sm"
                    />
                    <ArrowRight size={16} className="text-cyan-300" />
                  </StarBorder>
                </div>
              </form>
            </Card>
          </div>
        </motion.section>
      </motion.div>

      {dissolveTarget && (
        <ParticleDissolve
          targetElement={dissolveTarget}
          duration={1280}
          onComplete={onTransitionComplete}
        />
      )}
    </>
  )
}
