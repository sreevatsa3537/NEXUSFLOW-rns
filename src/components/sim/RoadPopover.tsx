import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import type { Road } from '../../engine/graph'

interface Props {
  road: Road
  pos: { x: number; y: number }
  onClose: () => void
  onSet: (level: 'low' | 'medium' | 'high' | 'closed') => void
}

export function RoadPopover({ road, pos, onClose, onSet }: Props) {
  const buttons: { key: 'low' | 'medium' | 'high' | 'closed'; label: string; color: string; icon?: JSX.Element }[] = [
    { key: 'low', label: 'Low', color: '#10B981' },
    { key: 'medium', label: 'Medium', color: '#F59E0B' },
    { key: 'high', label: 'High', color: '#EF4444' },
    { key: 'closed', label: 'Close Road', color: '#475569' },
  ]

  return (
    <AnimatePresence>
      {pos && (
        <motion.g
          key="popover"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.85 }}
          transform={`translate(${pos.x},${pos.y})`}
        >
          {/* Background card */}
          <rect
            x="-72" y="-38"
            width="144" height="48"
            rx="8"
            fill="var(--c-surface)"
            stroke="var(--c-border)"
            strokeWidth="1"
            filter="url(#glass-filter)"
          />

          {/* Buttons row */}
          <foreignObject x="-64" y="-26" width="128" height="20">
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              {buttons.map(({ key, label, color }) => (
                <motion.button
                  key={key}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => { onSet(key); onClose() }}
                  style={{
                    background: color,
                    border: 'none',
                    borderRadius: 4,
                    color: '#090D16',
                    fontFamily: 'var(--f-mono)',
                    fontSize: '0.65rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </motion.button>
              ))}
            </div>
          </foreignObject>
        </motion.g>
      )}
    </AnimatePresence>
  )
}
