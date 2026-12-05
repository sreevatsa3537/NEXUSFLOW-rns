// ─── Dijkstra + Alternative Path ─────────────────────────────────────────────

import type { Graph, Road } from './graph'
import { getAdjList, getEdge, getTravelTimeSeconds } from './graph'

export interface PathResult {
  path: string[]           // intersection ids
  distance: number         // total km
  travelTime: number       // total seconds (traffic-weighted)
  edges: Road[]
}

function buildWeight(
  road: Road,
  useDistance: boolean
): number {
  if (road.trafficLevel === 'closed') return Infinity
  if (useDistance) return road.distance
  return getTravelTimeSeconds(road)
}

export function dijkstra(
  g: Graph,
  start: string,
  end: string,
  useDistance: boolean = false,
): PathResult | null {
  const adj = getAdjList(g)
  const dist = new Map<string, number>()
  const prev = new Map<string, { road: Road; node: string } | null>()
  const pq: { node: string; dist: number }[] = []

  for (const id of g.intersections.keys()) {
    dist.set(id, Infinity)
    prev.set(id, null)
  }
  dist.set(start, 0)
  pq.push({ node: start, dist: 0 })

  while (pq.length > 0) {
    pq.sort((a, b) => a.dist - b.dist)
    const { node: cur } = pq.shift()!
    if (cur === end) break
    if (dist.get(cur)! === Infinity) continue

    for (const { to, road } of adj.get(cur) ?? []) {
      const w = buildWeight(road, useDistance)
      if (w === Infinity) continue
      const nd = dist.get(cur)! + w
      if (nd < dist.get(to)!) {
        dist.set(to, nd)
        prev.set(to, { road, node: cur })
        pq.push({ node: to, dist: nd })
      }
    }
  }

  if (dist.get(end) === Infinity) return null

  // reconstruct path
  const path: string[] = []
  const edges: Road[] = []
  let cur: string | null = end
  while (cur !== null) {
    path.unshift(cur)
    const p = prev.get(cur)
    if (p) edges.unshift(p.road)
    cur = p?.node ?? null
  }

  return {
    path,
    distance: edges.reduce((s, r) => s + r.distance, 0),
    travelTime: edges.reduce((s, road) => s + getTravelTimeSeconds(road), 0),
    edges,
  }
}

/**
 * Find the best alternative path that is edge-disjoint from the primary.
 * Tries forbidding each edge of the primary path one at a time.
 */
export function findAlternativePath(
  g: Graph,
  start: string,
  end: string,
  primaryPath: string[],
  useDistance: boolean,
): PathResult | null {
  const primaryEdges = new Set(primaryPath.map((_, i) => {
    if (i === 0) return ''
    return `${primaryPath[i - 1]}|${primaryPath[i]}`
  }).filter(Boolean))

  let best: PathResult | null = null
  let bestTime = Infinity

  for (const edgeKey of primaryEdges) {
    const [a, b] = edgeKey.split('|')
    const edge = getEdge(g, a, b)
    if (!edge) continue

    // Temporarily close this edge
    const savedLevel = edge.trafficLevel
    edge.trafficLevel = 'closed'
    const alt = dijkstra(g, start, end, useDistance)
    edge.trafficLevel = savedLevel

    if (!alt) continue
    const score = useDistance ? alt.distance : alt.travelTime
    if (score < bestTime) {
      bestTime = score
      best = alt
    }
  }

  return best
}

/** Return a human-readable reason for why this path was chosen */
export function explainPath(
  result: PathResult,
  isTrafficWeighted: boolean,
  hadAlternative: boolean,
): string {
  if (!result) return 'No path found between the selected points.'
  const km = result.distance.toFixed(1)
  const mins = (result.travelTime / 60).toFixed(0)
  if (isTrafficWeighted) {
    return hadAlternative
      ? `Fastest route via traffic-weighted time (~${mins} min). An alternative exists in case of incidents.`
      : `Shortest time route (~${mins} min) with no viable detour — be aware of congestion ahead.`
  }
  return hadAlternative
    ? `Shortest distance route (${km} km). Alternative available if conditions change.`
    : `Shortest distance route (${km} km). No detour available — road is the only option.`
}
