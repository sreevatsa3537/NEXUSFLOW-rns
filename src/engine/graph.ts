// ─── Graph Data Model ────────────────────────────────────────────────────────

export type TrafficLevel = 'low' | 'medium' | 'high' | 'closed'

export interface Intersection {
  id: string
  name: string
  x: number       // City-map x coordinate (0-100)
  y: number       // SVG canvas y (0-100)
  isEmergency?: boolean
}

export interface Road {
  id: string
  from: string    // intersection id
  to: string
  distance: number     // km
  trafficLevel: TrafficLevel
}

export interface Graph {
  intersections: Map<string, Intersection>
  roads: Road[]
}

// traffic multiplier applied to travel time
export const TRAFFIC_MULT: Record<TrafficLevel, number> = {
  closed: Infinity,
  low: 1.0,
  medium: 1.8,
  high: 3.0,
}

export const DEFAULT_SPEED_KMH = 40
export const VEHICLE_SPEED_MULTIPLIER = 2.25
export const VEHICLE_SPEED_KMH = DEFAULT_SPEED_KMH * VEHICLE_SPEED_MULTIPLIER

export function getTravelTimeSeconds(road: Road): number {
  if (road.trafficLevel === 'closed') return Infinity
  return road.distance / VEHICLE_SPEED_KMH * 3600 * TRAFFIC_MULT[road.trafficLevel]
}

export function createGraph(intersections: Intersection[], roads: Road[]): Graph {
  return {
    intersections: new Map(intersections.map(i => [i.id, i])),
    roads,
  }
}

export function getAdjList(g: Graph): Map<string, { to: string; road: Road }[]> {
  const adj = new Map<string, { to: string; road: Road }[]>()
  for (const i of g.intersections.keys()) adj.set(i, [])
  for (const road of g.roads) {
    if (road.trafficLevel === 'closed') continue
    adj.get(road.from)?.push({ to: road.to, road })
    adj.get(road.to)?.push({ to: road.from, road })
  }
  return adj
}

export function getEdge(g: Graph, a: string, b: string): Road | undefined {
  return g.roads.find(r =>
    (r.from === a && r.to === b) || (r.from === b && r.to === a)
  )
}
