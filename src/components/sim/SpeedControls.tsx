import { motion, AnimatePresence } from 'framer-motion'
import { Play, Pause, Rewind } from 'lucide-react'

interface Props {
  paused: boolean
  speed: number
  setPaused: (p: boolean) => void
  setSpeed: (s: number) => void
}

export function SpeedControls({ paused, speed, setPaused, setSpeed }: Props) {
  const speeds = [0.5, 1, 2]
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.8 }}
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
    >
      <div className="glass rounded-full px-4 py-2 flex items-center gap-3" style={{ fontFamily: 'var(--f-mono)' }}>
        {/* Speed buttons */}
        <div className="flex items-center gap-1">
          {speeds.map(s => (
            <motion.button
              key={s}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setSpeed(s)}
              className="px-2.5 py-1 rounded-full text-xs font-semibold transition-all"
              style={{
                background: speed === s ? 'rgba(0,240,255,0.2)' : 'transparent',
                border: `1px solid ${speed === s ? 'var(--c-cyan)' : 'var(--c-border)'}`,
                color: speed === s ? 'var(--c-cyan)' : 'var(--c-muted)',
              }}
            >
              {s}x
            </motion.button>
          ))}
        </div>

        {/* Pause/play */}
        <div className="w-px h-6" style={{ background: 'var(--c-border)' }} />

        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setPaused(!paused)}
          className="p-2 rounded-full transition-all"
          style={{
            background: paused ? 'rgba(245,158,11,0.2)' : 'rgba(0,240,255,0.2)',
            border: `1px solid ${paused ? '#F59E0B' : 'var(--c-cyan-)'}`,
          }}
        >
          {paused ? <Play size={14} style={{ color: paused ? '#F59E0B' : '#00F0FF' }} /> : <Pause size={14} style={{ color: paused ? '#F59E0B' : '#00F0FF' }} />}
        </motion.button>
      </div>
    </motion.div>
  )
}
