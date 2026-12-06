import { useState, useCallback, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Navigation } from 'lucide-react'
import { CityMap } from './sim/CityMap'
import { TopBar } from './sim/TopBar'
import { RightPanel } from './sim/RightPanel'
import { RoadPopover } from './sim/RoadPopover'
import { BottomLegend } from './sim/BottomLegend'
import { RouteDialog } from './landing/RouteDialog'
import { StarBorder } from './ui/StarBorder'
import { ShinyText } from './ui/ShinyText'
import { buildCityGraph, applyScenario, type ScenarioKey } from '../engine/presets'
import { dijkstra, findAlternativePath, type PathResult } from '../engine/dijkstra'
import { getTravelTimeSeconds, type Graph, type Road } from '../engine/graph'

interface SimulationScreenProps {
  onBack: () => void
  initialStart: string
  initialDestination: string
}

export function SimulationScreen({ onBack, initialStart, initialDestination }: SimulationScreenProps) {
  const [graph, setGraph] = useState<Graph>(() => buildCityGraph())
  const [useDistance, setUseDistance] = useState(false)
  const [emergencyMode, setEmergencyMode] = useState(false)
  const [start, setStart] = useState(initialStart)
  const [dest, setDest] = useState(initialDestination)

  // Arrival & next-stop planner state
  const [hasArrived, setHasArrived] = useState(false)
  const [nextStopOpen, setNextStopOpen] = useState(false)
  const [pendingRoute, setPendingRoute] = useState<{ start: string; destination: string } | null>(null)

  // Path computation
  const [pathEdges, setPathEdges] = useState<Road[]>([])
  const [path, setPath] = useState<string[]>([])
  const [altPath, setAltPath] = useState<string[]>([])
  const [altEdges, setAltEdges] = useState<PathResult | null>(null)
  const [disconnected, setDisconnected] = useState(false)

  // Road popover
  const [selectedRoad, setSelectedRoad] = useState<Road | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ x: number; y: number } | null>(null)

  // Scenario tracking
  const [scenarioKey, setScenarioKey] = useState<ScenarioKey | null>(null)

  // Recompute route when inputs change
  const recomputeRoute = useCallback(() => {
    if (!start || !dest || start === dest) {
      setPath([])
      setPathEdges([])
      setAltPath([])
      setAltEdges(null)
      setDisconnected(false)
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
        return
      }
      const alt = findAlternativePath(graph, start, dest, fallback.path, useDistance)
      setPath(fallback.path)
      setPathEdges(fallback.edges)
      setAltPath(alt?.path ?? [])
      setAltEdges(alt)
      setDisconnected(false)
      return
    }

    const alt = findAlternativePath(graph, start, dest, result.path, useDistance)
    setPath(result.path)
    setPathEdges(result.edges)
    setAltPath(alt?.path ?? [])
    setAltEdges(alt)
    setDisconnected(false)
  }, [graph, start, dest, useDistance])

  useEffect(() => { recomputeRoute() }, [recomputeRoute])

  // Scenario handler
  const handleScenario = useCallback((key: ScenarioKey) => {
    const freshGraph = buildCityGraph()
    applyScenario(freshGraph, key)
    setGraph({ ...freshGraph, roads: [...freshGraph.roads] })
    setScenarioKey(key)
  }, [])

  // Event handlers
  const handleRoadClick = useCallback((road: Road, e: React.MouseEvent<HTMLCanvasElement>) => {
    e.stopPropagation()
    setSelectedRoad(road)
    setPopoverPos({ x: e.clientX, y: e.clientY })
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

  const handleArrival = useCallback(() => {
    setHasArrived(true)
    setNextStopOpen(true)
  }, [])

  const handleNextStopSubmit = useCallback((nextStart: string, nextDestination: string) => {
    setPendingRoute({ start: nextStart, destination: nextDestination })
  }, [])

  const handleNextStopTransitionComplete = useCallback(() => {
    setNextStopOpen(false)
    if (pendingRoute) {
      setHasArrived(false)
      setStart(pendingRoute.start)
      setDest(pendingRoute.destination)
      setPendingRoute(null)
    }
  }, [pendingRoute])

  const arrivedLocationName = graph.intersections.get(dest)?.name

  return (
    <div className="relative w-full h-screen overflow-hidden">
      <TopBar
        useDistance={useDistance}
        setUseDistance={setUseDistance}
        emergencyMode={emergencyMode}
        setEmergencyMode={setEmergencyMode}
        onBack={onBack}
        scenarioKey={scenarioKey}
        onScenario={handleScenario}
      />
      <RightPanel
        route={path.length > 0 ? {
          path, edges: pathEdges,
          distance: pathEdges.reduce((s, e) => s + e.distance, 0),
          travelTime: pathEdges.reduce((sum, road) => sum + getTravelTimeSeconds(road), 0),
        } as PathResult : null}
        altRoute={altEdges ? { ...altEdges } : null}
        disconnected={disconnected}
        useDistance={useDistance}
        intersections={graph.intersections}
      />
      <CityMap
        graph={graph}
        path={path}
        edges={pathEdges}
        altPath={altPath}
        altEdges={altEdges?.edges ?? []}
        selectedRoadId={selectedRoad?.id ?? null}
        emergencyMode={emergencyMode}
        onRoadClick={handleRoadClick}
        onSVGClick={handleSVGClick}
        onArrival={handleArrival}
      />
      <BottomLegend visible />

      {/* Reopen button when user chose "Stay Parked" */}
      <AnimatePresence>
        {hasArrived && !nextStopOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.94 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="fixed right-4 bottom-5 z-50"
          >
            <StarBorder
              onClick={() => setNextStopOpen(true)}
              color="#00F0FF"
              speed="4s"
              innerClassName="h-11 px-5 py-0"
            >
              <Navigation className="size-4 text-cyan-300" />
              <ShinyText
                text="NEXT DESTINATION"
                speed={3.2}
                className="font-mono text-xs font-semibold tracking-[0.16em]"
              />
            </StarBorder>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Post-arrival "Where to next?" dialog that dissolves into air particles */}
      <AnimatePresence>
        {nextStopOpen && (
          <RouteDialog
            key={`next-${dest}`}
            mode="next-stop"
            initialStart={dest}
            arrivedLocationName={arrivedLocationName}
            onSubmit={handleNextStopSubmit}
            onTransitionComplete={handleNextStopTransitionComplete}
            onCancel={() => setNextStopOpen(false)}
          />
        )}
      </AnimatePresence>

      {selectedRoad && popoverPos && (
        <RoadPopover
          road={selectedRoad}
          pos={popoverPos}
          onClose={() => setSelectedRoad(null)}
          onSet={(level) => handleSetTraffic(selectedRoad, level)}
        />
      )}
    </div>
  )
}
