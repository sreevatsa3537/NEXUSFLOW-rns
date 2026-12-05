// ─── City Preset: 12 intersections + ~20 weighted roads ───────────────────────

import type { Graph, Intersection, Road, TrafficLevel } from './graph'
import { createGraph } from './graph'

export const CITY_INTERSECTIONS: Intersection[] = [
  { id: 'central-hub',    name: 'Central Hub',       x: 48, y: 50,  isEmergency: false },
  { id: 'city-hospital',  name: 'City Hospital',      x: 28, y: 22,  isEmergency: true  },
  { id: 'tech-park',      name: 'Tech Park',          x: 72, y: 18,  isEmergency: false },
  { id: 'metro-station',  name: 'Metro Station',      x: 18, y: 50,  isEmergency: false },
  { id: 'harbor-bridge',  name: 'Harbor Bridge',      x: 82, y: 65,  isEmergency: false },
  { id: 'university-sq',  name: 'University Square',   x: 15, y: 76,  isEmergency: false },
  { id: 'downtown-core',  name: 'Downtown Core',      x: 38, y: 35,  isEmergency: false },
  { id: 'med-district',   name: 'Medical District',    x: 22, y: 30,  isEmergency: true  },
  { id: 'tech-corridor',  name: 'Tech Corridor',       x: 65, y: 28,  isEmergency: false },
  { id: 'north-harbor',   name: 'North Harbor',        x: 58, y: 80,  isEmergency: false },
  { id: 'south-terminal', name: 'South Terminal',      x: 30, y: 85,  isEmergency: false },
  { id: 'east-gate',      name: 'East Gate',          x: 88, y: 42,  isEmergency: false },
]

export const BASE_ROADS: Road[] = [
  { id: 'r-metro-hub',      from: 'metro-station',   to: 'central-hub',     distance: 2.1, trafficLevel: 'low'    },
  { id: 'r-hub-downtown',   from: 'central-hub',     to: 'downtown-core',   distance: 1.4, trafficLevel: 'low'    },
  { id: 'r-hub-hospital',  from: 'central-hub',     to: 'city-hospital',   distance: 2.8, trafficLevel: 'low'    },
  { id: 'r-hub-east',       from: 'central-hub',     to: 'east-gate',      distance: 3.3, trafficLevel: 'low'    },
  { id: 'r-metro-med',      from: 'metro-station',   to: 'med-district',   distance: 1.9, trafficLevel: 'low'    },
  { id: 'r-metro-univ',     from: 'metro-station',   to: 'university-sq',  distance: 2.7, trafficLevel: 'medium' },
  { id: 'r-med-hospital',   from: 'med-district',    to: 'city-hospital',   distance: 0.9, trafficLevel: 'low'    },
  { id: 'r-med-downtown',   from: 'med-district',    to: 'downtown-core',   distance: 1.7, trafficLevel: 'medium' },
  { id: 'r-downtown-tech',  from: 'downtown-core',   to: 'tech-corridor',  distance: 2.2, trafficLevel: 'low'    },
  { id: 'r-tech-hub',       from: 'tech-corridor',   to: 'central-hub',     distance: 2.5, trafficLevel: 'low'    },
  { id: 'r-tech-park',      from: 'tech-corridor',   to: 'tech-park',      distance: 1.1, trafficLevel: 'low'    },
  { id: 'r-park-hub',       from: 'tech-park',       to: 'central-hub',     distance: 3.1, trafficLevel: 'medium' },
  { id: 'r-park-east',      from: 'tech-park',       to: 'east-gate',      distance: 2.0, trafficLevel: 'low'    },
  { id: 'r-east-north',     from: 'east-gate',       to: 'north-harbor',   distance: 2.6, trafficLevel: 'low'    },
  { id: 'r-east-harbor',    from: 'east-gate',       to: 'harbor-bridge',  distance: 2.3, trafficLevel: 'medium' },
  { id: 'r-harbor-north',   from: 'harbor-bridge',   to: 'north-harbor',   distance: 1.5, trafficLevel: 'low'    },
  { id: 'r-hub-north',      from: 'central-hub',     to: 'north-harbor',   distance: 2.9, trafficLevel: 'medium' },
  { id: 'r-north-south',    from: 'north-harbor',   to: 'south-terminal',  distance: 2.0, trafficLevel: 'low'    },
  { id: 'r-univ-south',     from: 'university-sq',   to: 'south-terminal',  distance: 1.6, trafficLevel: 'low'    },
  { id: 'r-hub-south',     from: 'central-hub',     to: 'south-terminal',  distance: 3.5, trafficLevel: 'high'   },
  { id: 'r-univ-south2',   from: 'university-sq',   to: 'south-terminal',  distance: 1.8, trafficLevel: 'low'    },
]

export function buildCityGraph(): Graph {
  return createGraph(
    [...CITY_INTERSECTIONS],
    BASE_ROADS.map(r => ({ ...r })),
  )
}

// ─── Scenario presets ─────────────────────────────────────────────────────────

export type ScenarioKey = 'rush-hour' | 'bridge-accident' | 'hospital-emergency' | 'reset-city'

export function applyScenario(g: Graph, key: ScenarioKey): void {
  // reset everything first
  for (const r of g.roads) {
    r.trafficLevel = BASE_ROADS.find(br => br.id === r.id)?.trafficLevel ?? 'low'
  }

  switch (key) {
    case 'rush-hour':
      for (const r of g.roads) {
        if (r.trafficLevel !== 'closed') r.trafficLevel = 'medium'
      }
      break
    case 'bridge-accident':
      for (const r of g.roads) r.trafficLevel = 'low'
      const br = g.roads.find(r => r.id === 'r-east-harbor')
      if (br) br.trafficLevel = 'closed'
      break
    case 'hospital-emergency':
      for (const r of g.roads) {
        if (r.trafficLevel === 'closed') continue
        if (r.id === 'r-metro-hub' || r.id === 'r-metro-med') r.trafficLevel = 'low'
        else r.trafficLevel = 'medium'
      }
      break
    case 'reset-city':
      // already reset
      break
  }
}

export const SCENARIO_DESCRIPTIONS: Record<ScenarioKey, string> = {
  'rush-hour': 'High congestion city-wide — all routes affected',
  'bridge-accident': 'Harbor Bridge incident — East Gate isolated',
  'hospital-emergency': 'Emergency priority — traffic cleared for City Hospital',
  'reset-city': 'Return to normal baseline traffic conditions',
}
