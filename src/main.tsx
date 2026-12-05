/* ─── Global style imports ─── */
import './index.css'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Hero } from './components/landing/Hero'
import { FeatureBento } from './components/landing/FeatureBento'
import { MiniCityBackground } from './components/landing/MiniCityBackground'
import { SimulationScreen } from './components/SimulationScreen'

declare global {
  interface Window {
    claude?: any
  }
}

function LandingScreen({ onLaunch }: { onLaunch: () => void }) {
  return (
    <div className="relative w-full h-screen overflow-hidden">
      <MiniCityBackground />
      <Hero onLaunch={onLaunch} />
      <FeatureBento />
    </div>
  )
}

function App() {
  const [inSimulation, setInSimulation] = useState(false)

  return (
    <AnimatePresence mode="wait">
      {!inSimulation ? (
        <motion.div
          key="landing"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <LandingScreen onLaunch={() => setInSimulation(true)} />
        </motion.div>
      ) : (
        <motion.div
          key="sim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <SimulationScreen onBack={() => setInSimulation(false)} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default App