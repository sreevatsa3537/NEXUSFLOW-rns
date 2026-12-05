import { useState, useCallback, useEffect } from 'react'
import { CityMap } from './sim/CityMap'
import { TopBar } from './sim/TopBar'
import { RightPanel } from './sim/RightPanel'
import { RoadPopover } from './sim/RoadPopover'
import { BottomLegend } from './sim/BottomLegend'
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
  const [start] = useState(initialStart)
  const [dest] = useState(initialDestination)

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

  // Compute routes on mount and when deps change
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
      />
      <BottomLegend
        visible
      />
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