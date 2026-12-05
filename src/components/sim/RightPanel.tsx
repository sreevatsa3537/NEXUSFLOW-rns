import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, AlertCircle, CheckCircle, Clock, MapPin } from 'lucide-react'
import { CountUp } from '../ui/CountUp'
import type { PathResult } from '../../engine/dijkstra'
import type { TrafficLevel } from '../../engine/graph'

interface Props {
  route: PathResult | null
  altRoute: PathResult | null
  disconnected: boolean
  useDistance: boolean
}

export function RightPanel({ route, altRoute, disconnected, useDistance }: Props) {
  const activeRoute = route ?? altRoute

  return (
    <motion.aside
      initial={{ x: 32, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="glass fixed top-16 right-0 z-40 flex flex-col px-4 py-4"
      style={{
        width: '14rem',
        maxHeight: 'calc(100vh - 16px)',
        overflowY: 'auto',
        borderRadius: 0,
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <motion.h2
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-sm font-semibold"
          style={{ color: 'var(--c-text)', fontFamily: 'var(--f-mono)' }}
        >
          Route Summary
        </h2>
        {disconnected && (
          <AnimatePresence>
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
            >
              <AlertCircle size={18} style={{ color: 'var(--c-crimson)' }} />
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* Disconnected warning state */}
      {disconnected ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-lg text-center"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)' }}
        >
          <AlertCircle size={24} style={{ color: 'var(--c-crimson)', margin: '0 auto 1rem' }} />
          <h3 className="text-sm font-semibold mb-2" style={{ color: '#F87171', fontFamily: 'var(--f-mono)' }}>
            No Alternative Path Available
          </h3>
          <p className="text-xs" style={{ color: 'var(--c-muted)', fontFamily: 'var(--f-display)', lineHeight: 1.5 }}>
            Destination is isolated due to road closures.
            <br />
            Open Edit Mode to reconnect or lower barriers.
          </p>
        </motion.div>
      ) : !activeRoute ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-lg text-center"
          style={{ background: 'rgba(148,163,184,0.08)', border: '1px solid rgba(148,163,184,0.3)' }}
        >
          <MapPin size={24} style={{ color: 'var(--c-muted)', margin: '0 auto 1rem' }} />
          <p className="text-xs" style={{ color: 'var(--c-muted)', fontFamily: 'var(--f-mono)' }}>
            Select start and destination to see the route.
          </p>
        </motion.div>
      ) : (
        <div className="space-y-3">
          {/* Path segments */}
          <AnimatePresence>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="flex flex-col gap-1.5">
                {activeRoute.path.map((id, i) => (
                  <div key={id} className="flex items-center gap-2.5 text-xs">
                    {i === 0 && <MapPin size={14} style={{ color: 'var(--c-emerald)' }} />}
                    {i === activeRoute.path.length - 1 && <MapPin size={14} style={{ color: 'var(--c-amber)' }} />}
                    {i > 0 && i < activeRoute.path.length - 1 && <ArrowRight size={14} style={{ color: 'var(--c-muted)' }} />}
                    <span style={{ fontFamily: 'var(--f-display)', color: 'var(--c-text)' }}>
                      {i === 0 ? 'Start' : i === activeRoute.path.length - 1 ? 'End' : id}
                    </span>
                  </div>
                ))}
              </div>
            </AnimatePresence>
          </AnimatePresence>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[rgba(255,255,255,0.08)]">
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5" style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}>Distance</p>
              <p className="text-sm font-semibold" style={{ color: 'var(--c-text)', fontFamily: 'var(--f-mono)' }}>
                {activeRoute.distance.toFixed(1)} km
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5" style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}>ETA</p>
              <p className="text-sm font-semibold" style={{ fontFamily: 'var(--f-mono)' }}>
                {Math.round(activeRoute.travelTime / 60)} min
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5" style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}>Speed</p>
              <p className="text-sm font-semibold" style={{ fontFamily: 'var(--f-mono)', color: 'var(--c-cyan)' }}>
                40 km/h
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5" style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}>Intersections</p>
              <p className="text-sm font-semibold" style={{ fontFamily: 'var(--f-mono)' }}>
                {activeRoute.path.length - 1} turns
              </p>
            </div>
          </div>

          {/* Alternativve */}
          {altRoute && (
            <div className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.08)]">
              <p className="text-xs" style={{ color: 'var(--c-muted)', fontFamily: 'var(--f-mono)' }}>
                <span style={{ color: 'var(--c-cyan)' }}>Alt:</span> {altRoute.distance.toFixed(1)} km • {Math.round(altRoute.travelTime / 60)} min
              </p>
            </div>
          )}
        </div>
      )}

      {/* Footer explanation */}
      <AnimatePresence>
        {disconnected ? null : (activeRoute && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 text-xs text-center"
            style={{ color: '#94A3B8', fontFamily: 'var(--f-display)', lineHeight: 1.5, padding: '0.5rem 0' }}
          >
            {useDistance ? (
              <>Shortest distance — fastest route may differ under congestion.</>
            ) : (
              <>Traffic-weighted fastest — automatically accounts for current conditions.</>
            )}
          </motion.p>
        ))}
      </AnimatePresence>
    </motion.aside>
  )
}
