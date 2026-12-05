import { motion } from 'framer-motion'
import { Activity, Route, Edit3, Home, Zap } from 'lucide-react'
import type { ScenarioKey } from '../../engine/presets'
import { SCENARIO_DESCRIPTIONS } from '../../engine/presets'

interface Props {
  useDistance: boolean
  setUseDistance: (v: boolean) => void
  emergencyMode: boolean
  setEmergencyMode: (v: boolean) => void
  editMode: boolean
  toggleEdit: () => void
  onBack: () => void
  scenarioKey: ScenarioKey | null
  onScenario: (key: ScenarioKey) => void
}

const SCENARIOS: ScenarioKey[] = ['rush-hour', 'bridge-accident', 'hospital-emergency', 'reset-city']

export function TopBar({
  useDistance, setUseDistance,
  emergencyMode, setEmergencyMode,
  editMode, toggleEdit,
  onBack, scenarioKey, onScenario,
}: Props) {
  return (
    <motion.div
      initial={{ y: -64, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="glass fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-5 py-3"
      style={{ borderRadius: 0 }}
    >
      {/* Left: back + title */}
      <div className="flex items-center gap-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm transition-opacity hover:opacity-80"
          style={{ color: 'var(--c-muted)', fontFamily: 'var(--f-display)' }}
        >
          <Home size={15} />
          <span className="hidden sm:inline">Overview</span>
        </button>
        <div className="w-px h-5" style={{ background: 'var(--c-border)' }} />
        <div className="flex items-center gap-2">
          <Activity size={16} style={{ color: 'var(--c-cyan)' }} />
          <span style={{ fontFamily: 'var(--f-mono)', fontWeight: 600, fontSize: '0.95rem', color: 'var(--c-text)', letterSpacing: '0.05em' }}>
            NEXUSFLOW
          </span>
        </div>
      </div>

      {/* Centre: routing mode toggle */}
      <div className="flex items-center gap-3">
        <span style={{ fontSize: '0.78rem', color: 'var(--c-muted)' }}>Shortest</span>
        <button
          onClick={() => setUseDistance(!useDistance)}
          className="relative flex items-center w-20 h-7 rounded-full transition-all"
          style={{ background: useDistance ? 'rgba(0,240,255,0.15)' : 'rgba(245,158,11,0.15)', border: '1px solid rgba(255,255,255,0.1)' }}
        >
          {/* Thumb */}
          <motion.div
            animate={{ x: useDistance ? 48 : 2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="absolute w-5 h-5 rounded-full"
            style={{ background: useDistance ? 'var(--c-cyan)' : 'var(--c-amber)' }}
          />
          {/* Labels */}
          <span style={{ fontSize: '0.65rem', color: 'var(--c-muted)', marginLeft: '1.5rem', fontFamily: 'var(--f-mono)' }}>
            km
          </span>
          <span style={{ fontSize: '0.65rem', color: 'var(--c-muted)', marginLeft: '0.3rem', fontFamily: 'var(--f-mono)' }}>
            ⏱
          </span>
        </button>
        <span style={{ fontSize: '0.78rem', color: 'var(--c-muted)' }}>Fastest</span>

        <div className="w-px h-5 mx-2" style={{ background: 'var(--c-border)' }} />

        {/* Emergency mode */}
        <button
          onClick={() => setEmergencyMode(!emergencyMode)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
          style={{
            background: emergencyMode ? 'rgba(255,42,95,0.2)' : 'transparent',
            border: `1px solid ${emergencyMode ? '#FF2A5F' : 'rgba(255,255,255,0.1)'}`,
            color: emergencyMode ? '#FF2A5F' : 'var(--c-muted)',
            fontFamily: 'var(--f-display)',
          }}
        >
          <Zap size={13} />
          <span>Emergency</span>
        </button>

        {/* Edit mode */}
        <button
          onClick={toggleEdit}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
          style={{
            background: editMode ? 'rgba(56,189,248,0.15)' : 'transparent',
            border: `1px solid ${editMode ? '#38BDF8' : 'rgba(255,255,255,0.1)'}`,
            color: editMode ? '#38BDF8' : 'var(--c-muted)',
            fontFamily: 'var(--f-display)',
          }}
        >
          <Edit3 size={12} />
          <span>Edit</span>
        </button>
      </div>

      {/* Right: scenario quick-select */}
      <div className="hidden md:flex items-center gap-1.5">
        {SCENARIOS.map(key => (
          <button
            key={key}
            onClick={() => onScenario(key)}
            className="px-2.5 py-1 rounded-md text-xs transition-all"
            style={{
              background: scenarioKey === key ? 'rgba(0,240,255,0.15)' : 'transparent',
              border: `1px solid ${scenarioKey === key ? 'rgba(0,240,255,0.4)' : 'rgba(255,255,255,0.08)'}`,
              color: scenarioKey === key ? 'var(--c-cyan)' : 'var(--c-muted)',
              fontFamily: 'var(--f-mono)',
            }}
            title={SCENARIO_DESCRIPTIONS[key]}
          >
            {key.replace('-', ' ')}
          </button>
        ))}
      </div>
    </motion.div>
  )
}
