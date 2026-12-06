import { motion } from 'framer-motion'
import { ArrowRight, Compass, Route, ShieldAlert, Sparkles, Zap } from 'lucide-react'
import { VEHICLE_SPEED_KMH } from '../../engine/graph'
import { MagnetButton } from '../ui/MagnetButton'
import { StarBorder } from '../ui/StarBorder'
import { ShinyText } from '../ui/ShinyText'
import { DecryptedText } from '../ui/DecryptedText'
import { SpotlightCard } from '../ui/SpotlightCard'
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import { CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card'
import { Separator } from '../ui/separator'

interface HeroProps {
  onLaunch: () => void
  onQuickStart: (start: string, destination: string) => void
  isLaunching: boolean
}

const FEATURES = [
  {
    icon: Route,
    badge: 'O(E log V)',
    title: 'Dynamic Dijkstra Engine',
    description: 'Switches live between traffic-weighted fastest ETA and shortest distance across 21 curved corridors.',
    spotlight: 'rgba(0, 240, 255, 0.18)',
    accent: 'text-cyan-300',
  },
  {
    icon: Compass,
    badge: 'Dual-Lane AI',
    title: 'Dedicated Express Corridor',
    description: 'Isolated express lane for your vehicle, separate NPC traffic lanes, and off-road destination pull-over bays.',
    spotlight: 'rgba(16, 185, 129, 0.18)',
    accent: 'text-emerald-300',
  },
  {
    icon: ShieldAlert,
    badge: 'Live Reroute',
    title: 'Emergency & Incident Control',
    description: 'Click any road in 3D to inject traffic jams, close bridges, or dispatch emergency priority routing.',
    spotlight: 'rgba(245, 158, 11, 0.18)',
    accent: 'text-amber-300',
  },
] as const

export function Hero({ onLaunch, onQuickStart, isLaunching }: HeroProps) {
  return (
    <section className="pointer-events-none relative z-10 flex h-dvh w-full flex-col justify-between overflow-hidden px-4 py-5 sm:px-8 sm:py-7">
      <h1 className="sr-only">NEXUSFLOW — Real-Time 3D Urban Traffic Routing</h1>

      {/* Ambient radial glow behind particle title */}
      <div
        className="pointer-events-none absolute left-1/2 top-[30%] h-[min(86vw,680px)] w-[min(86vw,680px)] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            'radial-gradient(circle, rgba(0,240,255,0.11) 0%, rgba(16,185,129,0.04) 42%, transparent 70%)',
        }}
      />

      {/* Top HUD Bar */}
      <motion.header
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3"
      >
        <Badge variant="glow" className="px-3 py-1">
          <span className="relative flex size-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-cyan-300" />
          </span>
          <ShinyText text="3D URBAN TRAFFIC SIMULATOR" speed={3.6} className="font-mono text-[11px] font-semibold" />
        </Badge>

        <div className="hidden items-center gap-3 rounded-full border border-white/10 bg-[#0b1220]/70 px-4 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-xl sm:flex">
          <DecryptedText text="12 INTERSECTIONS" speed={22} />
          <Separator orientation="vertical" className="h-3.5" />
          <DecryptedText text="21 WEIGHTED ROADS" speed={22} />
          <Separator orientation="vertical" className="h-3.5" />
          <span className="text-cyan-300">{VEHICLE_SPEED_KMH} KM/H EXPRESS</span>
        </div>
      </motion.header>

      {/* Center Action Zone (sits cleanly beneath the interactive particle NEXUSFLOW title) */}
      <div className="pointer-events-none flex flex-1 flex-col items-center justify-end pb-6 sm:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto flex max-w-2xl flex-col items-center text-center"
        >
          <p className="mb-6 max-w-xl text-sm leading-relaxed text-slate-300/90 sm:text-base">
            <DecryptedText
              text="Real-time Dijkstra graph routing inside an interactive 3D city — engineered with dedicated express lanes and instant incident rerouting."
              speed={12}
              animateOn="mount"
            />
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            <MagnetButton>
              <StarBorder
                onClick={onLaunch}
                disabled={isLaunching}
                color="#00F0FF"
                speed="4.2s"
                aria-label={isLaunching ? 'Building NEXUSFLOW simulation' : 'Plan a Route'}
                innerClassName="min-h-12 px-7 py-3.5"
              >
                <Sparkles className="size-4 text-cyan-300 transition-transform duration-300 group-hover:rotate-12" />
                <ShinyText
                  text={isLaunching ? 'BUILDING CITY...' : 'PLAN A ROUTE'}
                  speed={3}
                  className="font-mono text-sm font-semibold tracking-[0.2em]"
                />
                <ArrowRight className="size-4 text-cyan-300 transition-transform duration-200 group-hover:translate-x-1" />
              </StarBorder>
            </MagnetButton>

            <Button
              variant="glass"
              size="lg"
              disabled={isLaunching}
              onClick={() => onQuickStart('central-hub', 'city-hospital')}
              className="h-[52px] rounded-2xl px-5 font-mono text-xs tracking-[0.14em] uppercase sm:text-sm"
            >
              <Zap className="size-4 text-amber-400" />
              <span>Instant Demo</span>
            </Button>
          </div>

          <p className="mt-3.5 font-mono text-[11px] tracking-wider text-slate-400/80">
            Sweep cursor across the logo to scatter particles · Click anywhere for sparks
          </p>
        </motion.div>
      </div>

      {/* Bottom Feature Bento (React Bits SpotlightCard + shadcn Card & Badge) */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-auto mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 md:grid-cols-3"
      >
        {FEATURES.map(({ icon: Icon, badge, title, description, spotlight, accent }) => (
          <SpotlightCard
            key={title}
            spotlightColor={spotlight}
            className="hidden first:block md:block"
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 pt-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                  <Icon className={`size-4 ${accent}`} />
                </div>
                <CardTitle className="text-sm font-semibold text-slate-100">
                  {title}
                </CardTitle>
              </div>
              <Badge variant="secondary" className="text-[10px]">
                {badge}
              </Badge>
            </CardHeader>
            <CardContent className="pb-4">
              <CardDescription className="text-xs leading-relaxed text-slate-400">
                {description}
              </CardDescription>
            </CardContent>
          </SpotlightCard>
        ))}
      </motion.div>
    </section>
  )
}
