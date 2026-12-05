import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'

interface Props {
  visible: boolean
  onSelect: (label: string, key: 'rush-hour' | 'bridge-accident' | 'hospital-emergency' | 'reset-city') => void
  scenarioKey: string | null
}

export function BottomLegend({ visible, onSelect, scenarioKey }: Props) {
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
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
        >
          <div className="glass rounded-full px-4 py-2 flex items-center gap-4" style={{ fontFamily: 'var(--f-mono)' }}>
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

            <div className="w-px h-5" style={{ background: 'var(--c-border)' }} />

            {/* Scenario selector */}
            <select
              value={scenarioKey ?? ''}
              onChange={e => {
                const key = e.target.value as any
                if (key) onSelect(key, key)
              }}
              style={{
                background: 'var(--c-surface)',
                color: 'var(--c-text)',
                border: '1px solid var(--c-border)',
                borderRadius: '9999px',
                padding: '4px 10px',
                fontFamily: 'var(--f-mono)',
                fontSize: '0.8rem',
                cursor: 'pointer',
                minWidth: '110px',
              }}
            >
              <option value="" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>No preset</option>
              <option value="rush-hour" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>Rush Hour</option>
              <option value="bridge-accident" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>Bridge Accident</option>
              <option value="hospital-emergency" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>Hospital Emergency</option>
              <option value="reset-city" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>Reset City</option>
            </select>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
