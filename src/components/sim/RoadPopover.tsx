import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '../ui/button'
import type { Road } from '../../engine/graph'

const MotionButton = motion.create(Button)

interface Props {
  road: Road
  pos: { x: number; y: number }
  onClose: () => void
  onSet: (level: 'low' | 'medium' | 'high' | 'closed') => void
}

const buttons: { key: 'low' | 'medium' | 'high' | 'closed'; label: string; color: string }[] = [
  { key: 'low', label: 'Low', color: '#10B981' },
  { key: 'medium', label: 'Medium', color: '#F59E0B' },
  { key: 'high', label: 'High', color: '#EF4444' },
  { key: 'closed', label: 'Close', color: '#64748B' },
]

export function RoadPopover({ road, pos, onClose, onSet }: Props) {
  return (
    <AnimatePresence>
      <motion.div
        key={road.id}
        role="dialog"
        aria-label={`Controls for road ${road.from} to ${road.to}`}
        className="glass fixed z-[60] rounded-xl p-3 shadow-2xl"
        initial={{ opacity: 0, y: 8, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.94 }}
        style={{
          left: `clamp(140px, ${pos.x}px, calc(100vw - 140px))`,
          top: `max(110px, ${pos.y}px)`,
          transform: 'translate(-50%, calc(-100% - 12px))',
        }}
        onClick={event => event.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between gap-5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {road.from} ↔ {road.to}
          </span>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className="text-sm"
            onClick={onClose}
            aria-label="Close road controls"
          >
            ×
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          {buttons.map(({ key, label, color }) => (
            <MotionButton
              key={key}
              type="button"
              variant="outline"
              size="sm"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => { onSet(key); onClose() }}
              className="min-w-14 rounded-lg px-3 font-mono text-xs font-semibold text-slate-950 hover:text-slate-950"
              style={{ background: color, color: '#090D16' }}
            >
              {label}
            </MotionButton>
          ))}
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
