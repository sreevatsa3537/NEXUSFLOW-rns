import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, AlertCircle, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import type { PathResult } from '../../engine/dijkstra'
import { VEHICLE_SPEED_KMH } from '../../engine/graph'

interface Props {
  route: PathResult | null
  altRoute: PathResult | null
  disconnected: boolean
  useDistance: boolean
  intersections: ReadonlyMap<string, { id: string; name: string }>
}

export function RightPanel({ route, altRoute, disconnected, useDistance, intersections }: Props) {
  const activeRoute = route ?? altRoute
  const routeKey = activeRoute?.path.join('|') ?? ''
  const [collapsedRouteKey, setCollapsedRouteKey] = useState<string | null>(null)
  const collapsed = collapsedRouteKey === routeKey
  const manuallyExpandedRouteKey = useRef<string | null>(null)

  useEffect(() => {
    if (!routeKey) return
    const timer = window.setTimeout(() => {
      if (manuallyExpandedRouteKey.current !== routeKey) setCollapsedRouteKey(routeKey)
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [routeKey])

  return (
    <motion.aside
      initial={{ x: 32, opacity: 0 }}
      animate={{ x: collapsed ? 'calc(100% - 3.75rem)' : 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={`glass route-summary fixed z-40 flex flex-col ${collapsed ? 'p-2' : 'p-5'}`}
      style={{
        width: '18rem',
        maxHeight: 'calc(100dvh - 6.5rem)',
        overflowY: collapsed ? 'hidden' : 'auto',
      }}
    >
      {/* Header */}
      <div className={`flex items-center justify-between ${collapsed ? '' : 'mb-4'}`}>
        {!collapsed && (
          <motion.h2
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-sm font-semibold"
            style={{ color: 'var(--c-text)', fontFamily: 'var(--f-mono)' }}
          >
            Route Summary
          </motion.h2>
        )}
        <div className="flex items-center gap-2">
          {!collapsed && disconnected && (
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
          <button
            type="button"
            onClick={() => {
              manuallyExpandedRouteKey.current = collapsed ? routeKey : null
              setCollapsedRouteKey(collapsed ? null : routeKey)
            }}
            aria-label={collapsed ? 'Expand route summary' : 'Collapse route summary'}
            aria-expanded={!collapsed}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.12)] text-[var(--c-text)] transition-colors hover:bg-[rgba(255,255,255,0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--c-cyan)]"
          >
            {collapsed ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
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
                      {intersections.get(id)?.name ?? id.replaceAll('-', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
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
                {VEHICLE_SPEED_KMH} km/h
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5" style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}>Turns</p>
              <p className="text-sm font-semibold" style={{ fontFamily: 'var(--f-mono)' }}>
                {Math.max(0, activeRoute.path.length - 2)}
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
            className="route-summary__footer mt-4 text-xs text-center"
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
        </>
      )}
    </motion.aside>
  )
}
