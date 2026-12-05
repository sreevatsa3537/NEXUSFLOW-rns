import { motion, AnimatePresence } from 'framer-motion'
import { Select } from 'lucide-react'
import type { Intersection } from '../../engine/graph'

interface Props {
  start: string
  dest: string
  onStartChange: (id: string) => void
  onDestChange: (id: string) => void
  nodes: Intersection[]
}

export function LeftPanel({ start, dest, onStartChange, onDestChange, nodes }: Props) {
  const activeNodes = nodes.filter(n => !n.isEmergency || n.name === 'City Hospital')

  return (
    <motion.aside
      initial={{ x: -32, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="glass fixed top-16 left-0 z-40 flex flex-col px-4 py-4"
      style={{
        width: '14rem',
        maxHeight: 'calc(100vh - 16px)',
        overflowY: 'auto',
        borderRadius: 0,
      }}
    >
      {/* Start */}
      <div className="mb-4">
        <motion.label
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xs font-semibold uppercase tracking-wider mb-2"
          style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}
        >
          Start
        </motion.label>
        <select
          value={start}
          onChange={e => onStartChange(e.target.value)}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
          style={{
            background: 'var(--c-surface)',
            color: 'var(--c-text)',
            border: '1px solid var(--c-border)',
            fontFamily: 'var(--f-mono)',
          }}
        >
          <option value="" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>
            — Select origin —
          </option>
          {activeNodes.map(n => (
            <option key={n.id} value={n.id} style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>
              {n.name}
            </option>
          ))}
        </select>
      </div>

      {/* Destination */}
      <div className="mb-4">
        <motion.label
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-xs font-semibold uppercase tracking-wider mb-2"
          style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}
        >
          Destination
        </motion.label>
        <select
          value={dest}
          onChange={e => onDestChange(e.target.value)}
          className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
          style={{
            background: 'var(--c-surface)',
            color: 'var(--c-text)',
            border: '1px solid var(--c-border)',
            fontFamily: 'var(--f-mono)',
          }}
        >
          <option value="" style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>
            — Select destination —
          </option>
          {activeNodes.map(n => (
            <option key={n.id} value={n.id} style={{ background: 'var(--c-bg)', color: 'var(--c-text)' }}>
              {n.name}
            </option>
          ))}
        </select>
      </div>

      {/* Quick presets */}
      <div className="mt-2">
        <motion.label
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          delay={0.1}
          className="text-xs font-semibold uppercase tracking-wider mb-2"
          style={{ color: '#94A3B8', fontFamily: 'var(--f-mono)' }}
        >
          Presets
        </motion.label>
        <div className="flex flex-col gap-1.5">
          {[
            { k: 'rush-hour', label: 'Rush Hour' },
            { k: 'bridge-accident', label: 'Bridge Accident' },
            { k: 'hospital-emergency', label: 'Hospital Emergency' },
            { k: 'reset-city', label: 'Reset' },
          ].map(({ k, label }) => (
            <motion.button
              key={k}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                // Clear selections for hospital emergency preset
                if (k === 'hospital-emergency') {
                  // These will be set by the preset handler
                }
              }}
              className="w-full text-left px-2.5 py-1.5 text-xs rounded transition-all"
              style={{
                background: 'transparent',
                border: '1px solid var(--c-border)',
                color: 'var(--c-muted)',
                fontFamily: 'var(--f-mono)',
                fontSize: '0.75rem',
              }}
            >
              {label}
            </motion.button>
          ))}
        </div>
      </div>
    </motion.aside>
  )
}
