// ─── Traffic helpers ──────────────────────────────────────────────────────────

import type { TrafficLevel } from './graph'
import { TRAFFIC_MULT } from './graph'

export const TRAFFIC_LABEL: Record<TrafficLevel, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  closed: 'Closed',
}

export function travelTimeKmH(roadDistance: number, trafficLevel: TrafficLevel, kmH: number = 40): number {
  if (trafficLevel === 'closed') return Infinity
  return (roadDistance / kmH) * 60 * TRAFFIC_MULT[trafficLevel]
}
