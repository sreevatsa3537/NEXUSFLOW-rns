import { SpotlightCard } from '../ui/SpotlightCard'
import { AnimatePresence, motion } from 'framer-motion'
import { Route, AlertTriangle, Siren } from 'lucide-react'

const FEATURES = [
  {
    icon: Route,
    title: 'Dynamic Graph Network',
    desc: 'Weighted intersections and roads react live to traffic conditions — colour-coded congestion at a glance.',
    glow: 'rgba(0,240,255,0.1)',
  },
  {
    icon: AlertTriangle,
    title: 'Instant Incident Rerouting',
    desc: 'Automatic Dijkstra recalculation when accidents close roads — the cyan route smoothly migrates to the best detour.',
    glow: 'rgba(245,158,11,0.1)',
  },
  {
    icon: Siren,
    title: 'Emergency Priority Mode',
    desc: 'Ambulance routing bypasses all congestion and closures, strobing a red/blue siren halo as it drives to City Hospital.',
    glow: 'rgba(255,42,95,0.1)',
  },
]

export function FeatureBento() {
  return (
    <section className="px-6 pb-24">
      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
        <AnimatePresence>
          {FEATURES.map(({ icon: Icon, title, desc, glow }, i) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 32, scale: 0.94 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.55, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <SpotlightCard glowColor={glow} className="h-full flex flex-col gap-4">
                {/* Icon */}
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: `${glow}`, border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <Icon size={20} style={{ color: 'var(--c-cyan)' }} />
                </div>
                {/* Text */}
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--c-text)' }}>{title}</h3>
                  <p style={{ fontSize: '0.875rem', color: 'var(--c-muted)', lineHeight: 1.6 }}>{desc}</p>
                </div>
              </SpotlightCard>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  )
}
