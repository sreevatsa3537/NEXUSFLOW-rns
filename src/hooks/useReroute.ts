import { useState, useCallback, useEffect } from 'react'
import type { Graph, PathResult, TrafficLevel } from '../engine/graph'
import { dijkstra, findAlternativePath } from '../engine/dijkstra'

interface RouteState {
  path: string[]
  edges: import('../engine/graph').Road[]
  altPath: string[]
  altEdges: import('../engine/graph').Road[]
  explanation: string
  disconnected: boolean
}

export function useReroute(
  graph: Graph,
  start: string,
  dest: string,
  useDistance: boolean,
  emergencyMode: boolean,
) {
  const [route, setRoute] = useState<RouteState>({
    path: [], edges: [], altPath: [], altEdges: [], explanation: '', disconnected: false,
  })

  const recompute = useCallback(() => {
    if (!start || !dest || start === dest) {
      setRoute({ path: [], edges: [], altPath: [], altEdges: [], explanation: '', disconnected: false })
      return
    }

    const result = dijkstra(graph, start, dest, useDistance)

    if (!result) {
      // Try the other mode as a last resort
      const fallback = dijkstra(graph, start, dest, !useDistance)
      if (!fallback) {
        setRoute({ path: [], edges: [], altPath: [], altEdges: [], explanation: 'No path found — destination may be unreachable due to road closures.', disconnected: true })
        return
      }
      setRoute({
        path: fallback.path, edges: fallback.edges,
        altPath: [], altEdges: [],
        explanation: fallback.explanation,
        disconnected: false,
      })
      return
    }

    const altResult = findAlternativePath(graph, start, dest, result.path, useDistance)
    const reason = (() => {
      const km = result.distance.toFixed(1)
      const mins = (result.travelTime / 60).toFixed(0)
      if (useDistance) return `Shortest distance: ${km} km.${altResult ? ' Alternate available.' : ' No detour.'}`
      return `Fastest route: ~${mins} min${result.travelTime !== result.distance ? ' (traffic-weighted)' : ''}.${altResult ? ' Alternate available.' : ' No detour.'}`
    })()

    setRoute({
      path: result.path,
      edges: result.edges,
      altPath: altResult?.path ?? [],
      altEdges: altResult?.edges ?? [],
      explanation: reason,
      disconnected: false,
    })
  }, [graph, start, dest, useDistance])

  useEffect(() => { recompute() }, [recompute])

  return { route, recompute }
}
