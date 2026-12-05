import { useState, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Building2 } from 'lucide-react'
import { Hero } from './landing/Hero'
import { FeatureBento } from './landing/FeatureBento'
import { MiniCityBackground } from './landing/MiniCityBackground'
import { CityMap } from './sim/CityMap'
import { TopBar } from './sim/TopBar'
import { LeftPanel } from './sim/LeftPanel'
import { RightPanel } from './sim/RightPanel'
import { RoadPopover } from './sim/RoadPopover'
import { SpeedControls } from './sim/SpeedControls'
import { BottomLegend } from './sim/BottomLegend'
import { buildCityGraph, CITY_INTERSECTIONS, applyScenario, type ScenarioKey } from '../engine/presets'
import { dijkstra, findAlternativePath, type PathResult } from '../engine/dijkstra'
import type { Graph, Road } from '../engine/graph'

export function SimulationScreen({ onBack }: { onBack: () => void }) {
  const [graph, setGraph] = useState<Graph>(() => buildCityGraph())
  const [useDistance, setUseDistance] = useState(false)
  const [emergencyMode, setEmergencyMode] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [start, setStart] = useState('')
  const [dest, setDest] = useState('')

  // Vehicle animation progress
  const progressRef = useRef(0)
  const [progress, setProgress] = useState(0)
  const speedRef = useRef(1)
  const pausedRef = useRef(false)
  const lastPosRef = useRef(0)

  // Path computation
  const [pathEdges, setPathEdges] = useState<Road[]>([])
  const [edgeMap, setEdgeMap] = useState<Map<string, Road>>(new Map())
  const [path, setPath] = useState<string[]>([])
  const [altPath, setAltPath] = useState<string[]>([])
  const [altEdges, setAltEdges] = useState<PathResult | null>(null)
  const [disconnected, setDisconnected] = useState(false)
  const [explanation, setExplanation] = useState('')

  // Road popover
  const [selectedRoad, setSelectedRoad] = useState<Road | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ x: number; y: number } | null>(null)

  // Scenario tracking
  const [scenarioKey, setScenarioKey] = useState<ScenarioKey | null>(null)

  // Regenerate graph when scenario changes
  const handleScenario = useCallback((key: ScenarioKey) => {
    const freshGraph = buildCityGraph()
    applyScenario(freshGraph, key)
    setGraph({ ...freshGraph, roads: [...freshGraph.roads] })
    setScenarioKey(key)
  }, [])

  // Recompute route when inputs change
  const recomputeRoute = useCallback(() => {
    if (!start || !dest || start === dest) {
      setPath([])
      setPathEdges([])
      setAltPath([])
      setAltEdges(null)
      setDisconnected(false)
      setExplanation('')
      return
    }

    const result = dijkstra(graph, start, dest, useDistance)
    if (!result) {
      const fallback = dijkstra(graph, start, dest, !useDistance)
      if (!fallback) {
        setPath([])
        setPathEdges([])
        setAltPath([])
        setAltEdges(null)
        setDisconnected(true)
        setExplanation('No valid path found. Adjust road states or try another destination.')
        return
      }
      const alt = findAlternativePath(graph, start, dest, fallback.path, useDistance)
      setPath(fallback.path)
      setPathEdges(fallback.edges)
      setAltPath(alt?.path ?? [])
      setAltEdges(alt)
      setDisconnected(!alt)
      setExplanation(useDistance
        ? `Shortest distance: ${fallback.distance.toFixed(1)} km • ~${Math.round(fallback.travelTime/60)} min ${alt ? '(alt available)' : '(no detour)'}`
        : `Fastest route: ~${Math.round(fallback.travelTime/60)} min ${alt ? '(alt available)' : '(no detour)'}`
      )
      return
    }

    const alt = findAlternativePath(graph, start, dest, result.path, useDistance)
    setPath(result.path)
    setPathEdges(result.edges)
    setAltPath(alt?.path ?? [])
    setAltEdges(alt)
    setDisconnected(!alt)
    setExplanation(useDistance
      ? `Shortest distance: ${result.distance.toFixed(1)} km • ~${Math.round(result.travelTime/60)} min ${alt ? '(alt available)' : '(no detour)'}`
      : `Fastest route: ~${Math.round(result.travelTime/60)} min ${alt ? '(alt available)' : '(no detour)'}`
    )
  }, [graph, start, dest, useDistance])

  // Compute edge map for quick lookup
  useEffect(() => {
    const map = new Map<string, Road>()
    for (const e of pathEdges) map.set(`${e.id}`, e)
    setEdgeMap(map)
  }, [pathEdges])

  // Vehicle animation loop
  useEffect(() => {
    if (!start || !dest || path.length < 2 || pausedRef.current) {
      progressRef.current = 0
      setProgress(0)
      return
    }

    let animationId: number
    const step = (ts: number) => {
      if (!pausedRef.current) {
        const dist = ts - lastPosRef.current
        const step = (dist / 100) * speedRef.current
        progressRef.current = Math.min(progressRef.current + step / (path.length * 100), path.length - 1)
        setProgress(progressRef.current)
      }
      lastPosRef.current = ts
      animationId = requestAnimationFrame(step)
    }
    animationId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(animationId)
  }, [start, dest, path, pausedRef.current])

  // Reset progress when route changes
  useEffect(() => {
    if (path.length < 2) {
      progressRef.current = 0
      setProgress(0)
    }
  }, [path])

  // Event handlers
  const handleRoadClick = useCallback((road: Road, e: React.MouseEvent) => {
    e.stopPropagation()
    setSelectedRoad(road)
    // Position popover near click but within bounds
    const svg = e.currentTarget instanceof SVGElement ? e.currentTarget : (e.currentTarget as SVGGraphicsElement).ownerSVGElement
    if (svg) {
      const rect = svg.getBoundingClientRect()
      setPopoverPos({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
      })
    }
  }, [])

  const handleSVGClick = useCallback(() => {
    setSelectedRoad(null)
    setPopoverPos(null)
  }, [])

  const handleSetTraffic = useCallback((road: Road, level: 'low' | 'medium' | 'high' | 'closed') => {
    road.trafficLevel = level
    setGraph({ ...graph, roads: [...graph.roads] })
    recomputeRoute()
  }, [graph, recomputeRoute])

  const handleSpeedChange = useCallback((s: number) => {
    speedRef.current = s
  }, [])

  const handlePauseChange = useCallback((p: boolean) => {
    pausedRef.current = p
  }, [])

  return (
    <div className="relative w-full h-screen overflow-hidden">
      {/* Landing view */}
      {!start && !dest && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative z-10"
          >
            <MiniCityBackground />
            <Hero onLaunch={() => {
              setStart('central-hub')
              setDest('city-hospital')
            }} />
            <FeatureBento />
          </motion.div>
        </AnimatePresence>
      )}

      {/* Simulation view */}
      <AnimatePresence>
        {(start || dest) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 z-10"
          >
            <TopBar
              useDistance={useDistance}
              setUseDistance={setUseDistance}
              emergencyMode={emergencyMode}
              setEmergencyMode={setEmergencyMode}
              editMode={editMode}
              toggleEdit={toggleEditMode}
              onBack={onBack}
              scenarioKey={scenarioKey}
              onScenario={handleScenario}
            />
            <LeftPanel
              start={start}
              dest={dest}
              onStartChange={setStart}
              onDestChange={setDest}
              nodes={CITY_INTERSECTIONS}
            />
            <RightPanel route={path.length > 0 ? {
              path, edges: pathEdges, distance: pathEdges.reduce((s, e) => s + e.distance, 0),
              travelTime: pathEdges.reduce((s, e) => s + e.distance * (e.trafficLevel === 'closed' ? Infinity :
                e.trafficLevel === 'low' ? 1 : e.trafficLevel === 'medium' ? 1.8 : 3), 0),
            } as PathResult : null}
              altRoute={altEdges ? { ...altEdges } : null}
              disconnected={disconnected}
              useDistance={useDistance}
            />
            <CityMap
              graph={graph}
              path={path}
              edges={pathEdges}
              altPath={altPath}
              altEdges={altEdges}
              selectedRoadId={selectedRoad?.id ?? null}
              popoverPos={popoverPos}
              emergencyMode={emergencyMode}
              editMode={editMode}
              pendingFrom={null}
              vehicleProgress={progress}
              onRoadClick={handleRoadClick}
              onNodeClick={() => {}}
              onSVGClick={handleSVGClick}
            />
            <SpeedControls
              paused={pausedRef.current}
              speed={speedRef.current}
              setPaused={handlePauseChange}
              setSpeed={handleSpeedChange}
            />
            <BottomLegend
              visible={true}
              onSelect={handleScenario}
              scenarioKey={scenarioKey}
            />

            {/* Road popover */}
            {selectedRoad && popoverPos && (
              <RoadPopover
                road={selectedRoad}
                pos={popoverPos}
                onClose={() => setSelectedRoad(null)}
                onSet={(level) => handleSetTraffic(selectedRoad, level)}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function toggleEditMode() {/* managed in parent */}
