import { motion } from 'framer-motion'
import { Activity, Home, Zap } from 'lucide-react'
import { Button } from '../ui/button'
import type { ScenarioKey } from '../../engine/presets'

const MotionButton = motion.create(Button)

const SCENARIOS: ScenarioKey[] = ['rush-hour', 'bridge-accident', 'hospital-emergency', 'reset-city']
const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  'rush-hour': 'Rush Hour',
  'bridge-accident': 'Bridge Accident',
  'hospital-emergency': 'Hospital Emergency',
  'reset-city': 'Reset City',
}

export function TopBar({
  useDistance, setUseDistance,
  emergencyMode, setEmergencyMode,
  onBack, scenarioKey, onScenario,
}: {
  useDistance: boolean
  setUseDistance: (v: boolean) => void
  emergencyMode: boolean
  setEmergencyMode: (v: boolean) => void
  onBack: () => void
  scenarioKey: ScenarioKey | null
  onScenario: (key: ScenarioKey) => void
}) {
  return (
    <motion.div
      initial={{ y: -64, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="glass simulation-toolbar fixed inset-x-0 top-0 z-50 grid items-center gap-3 px-4 py-3 sm:px-5"
      style={{ borderRadius: 0 }}
    >
      {/* Left: back + title */}
      <div className="toolbar-brand flex min-w-0 items-center gap-3">
        <MotionButton
          variant="ghost"
          size="sm"
          onClick={onBack}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          className="toolbar-overview-button gap-2 font-normal"
          style={{ fontFamily: 'var(--f-display)' }}
        >
          <Home size={15} />
          <span className="hidden sm:inline">Overview</span>
        </MotionButton>
        <div className="h-6 w-px shrink-0" style={{ background: 'var(--c-border)' }} />
        <div className="flex items-center gap-2 whitespace-nowrap">
          <Activity size={16} style={{ color: 'var(--c-cyan)' }} />
          <span style={{ fontFamily: 'var(--f-mono)', fontWeight: 600, fontSize: '0.95rem', color: 'var(--c-text)', letterSpacing: '0.05em' }}>
            NEXUSFLOW
          </span>
        </div>
      </div>

      {/* Centre: routing mode toggle */}
      <div className="toolbar-controls flex items-center justify-center gap-2">
        <div className="route-mode-toggle" role="group" aria-label="Route optimization mode">
          <MotionButton
            variant="ghost"
            size="sm"
            onClick={() => setUseDistance(true)}
            aria-pressed={useDistance}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            className="route-mode-option"
          >
            {useDistance && (
              <motion.span
                layoutId="route-mode-highlight"
                className="route-mode-highlight route-mode-highlight--distance"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              />
            )}
            <span className={`route-mode-label ${useDistance ? 'route-mode-label--active-distance' : ''}`}>Distance</span>
          </MotionButton>
          <MotionButton
            variant="ghost"
            size="sm"
            onClick={() => setUseDistance(false)}
            aria-pressed={!useDistance}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            className="route-mode-option"
          >
            {!useDistance && (
              <motion.span
                layoutId="route-mode-highlight"
                className="route-mode-highlight route-mode-highlight--fastest"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              />
            )}
            <span className={`route-mode-label ${!useDistance ? 'route-mode-label--active-fastest' : ''}`}>Fastest</span>
          </MotionButton>
        </div>
        <MotionButton
          variant={emergencyMode ? 'destructive' : 'outline'}
          size="default"
          onClick={() => setEmergencyMode(!emergencyMode)}
          aria-pressed={emergencyMode}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          className={`toolbar-emergency-button gap-2 font-semibold ${emergencyMode ? 'toolbar-emergency-button--active' : ''}`}
          style={{ fontFamily: 'var(--f-display)' }}
        >
          <motion.span
            animate={emergencyMode ? { scale: [1, 1.16, 1] } : { scale: 1 }}
            transition={emergencyMode ? { duration: 1.2, repeat: Infinity } : { duration: 0.2 }}
          >
            <Zap size={16} />
          </motion.span>
          <span>Emergency</span>
        </MotionButton>
      </div>

      <div className="toolbar-scenario flex justify-end">
        <select
          aria-label="Traffic scenario"
          className="toolbar-select"
          value={scenarioKey ?? ''}
          onChange={event => {
            const key = event.target.value as ScenarioKey | ''
            if (key) onScenario(key)
          }}
          style={{ fontFamily: 'var(--f-mono)' }}
        >
          <option value="">Normal traffic</option>
          {SCENARIOS.map(key => (
            <option key={key} value={key}>{SCENARIO_LABELS[key]}</option>
          ))}
        </select>
      </div>
    </motion.div>
  )
}