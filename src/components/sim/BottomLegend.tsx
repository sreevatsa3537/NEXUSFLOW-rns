import { motion, AnimatePresence } from 'framer-motion'

interface Props {
  visible: boolean
}

export function BottomLegend({ visible }: Props) {
  const items = [
    { label: 'Low Traffic', color: '#10B981' },
    { label: 'Medium Traffic', color: '#F59E0B' },
    { label: 'High Traffic', color: '#EF4444' },
    { label: 'Closed', color: '#475569' },
  ]

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          className="traffic-legend fixed bottom-5 left-1/2 z-50 -translate-x-1/2"
        >
          <div className="glass flex items-center gap-4 rounded-2xl px-5 py-3" style={{ fontFamily: 'var(--f-mono)' }}>
            {/* Traffic legend */}
            <div className="flex items-center gap-3">
              <span className="text-xs" style={{ color: '#94A3B8' }}>Traffic:</span>
              {items.map(({ label, color }) => (
                <div key={label} className="flex items-center gap-1">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: color }}
                  />
                  <span className="text-xs" style={{ color: 'var(--c-muted)', fontFamily: 'var(--f-display)' }}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
