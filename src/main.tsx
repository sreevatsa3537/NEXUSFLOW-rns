/* ─── Global style imports ─── */
import './index.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, AnimatePresence } from 'framer-motion'
import { Hero } from './components/landing/Hero'
import { MiniCityBackground } from './components/landing/MiniCityBackground'
import { RouteDialog } from './components/landing/RouteDialog'
import { SimulationScreen } from './components/SimulationScreen'
import { ClickSpark } from './components/ui/ClickSpark'

function LandingScreen({
  onLaunch,
  onQuickStart,
  isRebuilding,
}: {
  onLaunch: () => void
  onQuickStart: (start: string, destination: string) => void
  isRebuilding: boolean
}) {
  return (
    <ClickSpark sparkColor="#00F0FF" sparkSize={11} sparkRadius={22} sparkCount={10} duration={420}>
      <div className="landing-grid relative h-dvh w-full overflow-hidden">
        <MiniCityBackground rebuilding={isRebuilding} />
        <Hero
          onLaunch={onLaunch}
          onQuickStart={onQuickStart}
          isLaunching={isRebuilding}
        />
      </div>
    </ClickSpark>
  )
}

function App() {
  const [inSimulation, setInSimulation] = useState(false)
  const [isRebuilding, setIsRebuilding] = useState(false)
  const [routeDialogOpen, setRouteDialogOpen] = useState(false)
  const [route, setRoute] = useState<{ start: string; destination: string } | null>(null)
  const launchTimerRef = useRef<number | null>(null)

  const handleLaunch = useCallback(() => {
    if (launchTimerRef.current !== null) window.clearTimeout(launchTimerRef.current)
    setIsRebuilding(true)
    launchTimerRef.current = window.setTimeout(() => {
      setRouteDialogOpen(true)
      launchTimerRef.current = null
    }, 650)
  }, [])

  const handleQuickStart = useCallback((start: string, destination: string) => {
    if (launchTimerRef.current !== null) window.clearTimeout(launchTimerRef.current)
    setRoute({ start, destination })
    setIsRebuilding(true)
    launchTimerRef.current = window.setTimeout(() => {
      setRouteDialogOpen(false)
      setInSimulation(true)
      setIsRebuilding(false)
      launchTimerRef.current = null
    }, 600)
  }, [])

  const handleRouteSubmit = useCallback((start: string, destination: string) => {
    setRoute({ start, destination })
    setIsRebuilding(true)
  }, [])

  const handleRouteTransitionComplete = useCallback(() => {
    setRouteDialogOpen(false)
    setInSimulation(true)
    setIsRebuilding(false)
  }, [])

  const handleRouteCancel = useCallback(() => {
    if (launchTimerRef.current !== null) {
      window.clearTimeout(launchTimerRef.current)
      launchTimerRef.current = null
    }
    setRouteDialogOpen(false)
    setIsRebuilding(false)
  }, [])

  useEffect(() => () => {
    if (launchTimerRef.current !== null) window.clearTimeout(launchTimerRef.current)
  }, [])

  return (
    <>
      <AnimatePresence mode="wait">
        {!inSimulation ? (
          <motion.div
            key="landing"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <LandingScreen
              onLaunch={handleLaunch}
              onQuickStart={handleQuickStart}
              isRebuilding={isRebuilding}
            />
          </motion.div>
        ) : (
          <motion.div
            key="sim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <SimulationScreen
              onBack={() => setInSimulation(false)}
              initialStart={route?.start ?? 'central-hub'}
              initialDestination={route?.destination ?? 'south-terminal'}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {routeDialogOpen && !inSimulation && (
          <RouteDialog
            onSubmit={handleRouteSubmit}
            onTransitionComplete={handleRouteTransitionComplete}
            onCancel={handleRouteCancel}
          />
        )}
      </AnimatePresence>
    </>
  )
}

export default App

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root was not found')
const root = import.meta.hot?.data.root ?? createRoot(rootElement)
if (import.meta.hot) {
  import.meta.hot.data.root = root
  import.meta.hot.accept()
}
root.render(<App />)
