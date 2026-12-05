/* ─── Global style imports ─── */
import './index.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, AnimatePresence } from 'framer-motion'
import { Hero } from './components/landing/Hero'
import { MiniCityBackground } from './components/landing/MiniCityBackground'
import { RouteDialog } from './components/landing/RouteDialog'
import { SimulationScreen } from './components/SimulationScreen'

function LandingScreen({
  onLaunch,
  isRebuilding,
}: {
  onLaunch: () => void
  isRebuilding: boolean
}) {
  return (
    <div className="relative w-full h-screen overflow-hidden">
      <MiniCityBackground rebuilding={isRebuilding} />
      <Hero onLaunch={onLaunch} isLaunching={isRebuilding} />
    </div>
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
    }, 1000)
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