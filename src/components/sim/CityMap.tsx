import { motion, AnimatePresence } from 'framer-motion'
import type { Graph, Road, TrafficLevel, Intersection } from '../../engine/graph'

interface Props {
  graph: Graph
  path: string[]
  edges: Road[]
  altPath: string[]
  altEdges: Road[]
  selectedRoadId: string | null
  popoverPos: { x: number; y: number } | null
  emergencyMode: boolean
  editMode: boolean
  pendingFrom: string | null
  vehicleProgress: number   // 0-1 along the active path
  onRoadClick: (road: Road, e: React.MouseEvent) => void
  onNodeClick: (id: string) => void
  onSVGClick: (e: React.MouseEvent) => void
}

const TRAFFIC_STROKE: Record<TrafficLevel, string> = {
  low:    '#10B981',
  medium: '#F59E0B',
  high:   '#EF4444',
  closed: '#475569',
}

const TRAFFIC_DASH: Record<TrafficLevel, string> = {
  low:    '6 4',
  medium: '5 5',
  high:   '4 6',
  closed: '8 8',
}

// Flow speed inversely proportional to traffic multiplier (higher congestion = slower flow)
const FLOW_DURATION: Record<TrafficLevel, string> = {
  low:    '1.2s',
  medium: '2.2s',
  high:   '4s',
  closed: '0s',
}

export function CityMap({
  graph, path, edges, altPath, altEdges,
  selectedRoadId, popoverPos, emergencyMode, editMode, pendingFrom,
  vehicleProgress,
  onRoadClick, onNodeClick, onSVGClick,
}: Props) {

  const nodeMap = graph.intersections

  // Build a set of path edge keys for quick lookup
  const pathEdgeSet = new Set(
    edges.map(e => `${e.from}|${e.to}`)
  )
  const altEdgeSet = new Set(
    altEdges.map(e => `${e.from}|${e.to}`)
  )

  function getRoadKey(r: Road) { return `${r.from}|${r.to}` }
  function isOnPath(r: Road)   { return pathEdgeSet.has(getRoadKey(r)) || pathEdgeSet.has(`${r.to}|${r.from}`) }
  function isOnAlt(r: Road)    { return !isOnPath(r) && (altEdgeSet.has(getRoadKey(r)) || altEdgeSet.has(`${r.to}|${r.from}`)) }
  function isSelected(r: Road) { return r.id === selectedRoadId }

  // Compute vehicle position along path
  const nodePositions: Map<string, { x: number; y: number }> = new Map()
  for (const [id, node] of nodeMap) nodePositions.set(id, { x: node.x, y: node.y })

  const vehicleCoords = (() => {
    if (path.length < 2 || vehicleProgress <= 0) return null
    const totalSegments = path.length - 1
    const exactSegment = vehicleProgress * totalSegments
    const segIdx = Math.min(Math.floor(exactSegment), totalSegments - 1)
    const segFrac = exactSegment - segIdx
    const a = nodePositions.get(path[segIdx])!
    const b = nodePositions.get(path[segIdx + 1])!
    return { x: a.x + (b.x - a.x) * segFrac, y: a.y + (b.y - a.y) * segFrac }
  })()

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
      className="w-full h-full"
      style={{ background: 'transparent' }}
      onClick={onSVGClick}
    >
      <defs>
        {/* Glow filters */}
        <filter id="glow-cyan">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="glow-soft">
          <feGaussianBlur stdDeviation="0.8" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="siren-red">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="siren-blue">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* ── Road segments ─────────────────────────────────────────── */}
      {graph.roads.map(road => {
        const a = nodePositions.get(road.from)
        const b = nodePositions.get(road.to)
        if (!a || !b) return null

        const onPath   = isOnPath(road)
        const onAlt    = isOnAlt(road)
        const selected = isSelected(road)

        // Base style
        let stroke  = TRAFFIC_STROKE[road.trafficLevel]
        let dash    = TRAFFIC_STROKE[road.trafficLevel] === '#475569' ? TRAFFIC_DASH.closed : 'none'
        let w       = 0.4
        let glow    = false
        let anim    = 'none'
        let animDur = FLOW_DURATION[road.trafficLevel]
        let opacity = 1

        if (onPath) {
          stroke = emergencyMode ? '#FF2A5F' : '#00F0FF'
          w      = 0.65
          glow   = true
          anim   = 'road-flow'
          opacity = 1
        } else if (onAlt) {
          stroke = '#38BDF8'
          w      = 0.4
          anim   = 'road-flow'
          animDur = '2s'
          opacity = 0.55
        } else if (road.trafficLevel === 'closed') {
          opacity = 0.5
        }

        if (selected) w += 0.2

        return (
          <g key={road.id} onClick={(e) => { e.stopPropagation(); onRoadClick(road, e) }} style={{ cursor: 'pointer' }}>
            {/* Wide transparent hit area */}
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="transparent" strokeWidth="3"
            />
            {/* Visual line */}
            <motion.line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={stroke}
              strokeWidth={w}
              strokeDasharray={dash === 'none' ? (anim !== 'none' ? TRAFFIC_DASH[road.trafficLevel] : 'none') : dash}
              strokeLinecap="round"
              opacity={opacity}
              filter={glow ? 'url(#glow-cyan)' : undefined}
              animate={{
                strokeDashoffset: [0, -24],
              }}
              transition={{
                strokeDashoffset: { duration: parseFloat(animDur), repeat: Infinity, ease: 'linear' },
              }}
              style={{ strokeDashoffset: 0 }}
            />

            {/* Closed road × badge */}
            {road.trafficLevel === 'closed' && (
              <>
                <line
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="#EF4444" strokeWidth="0.5" opacity="0.6"
                  strokeDasharray="2 2"
                />
                {/* Pulsing X at midpoint */}
                <g transform={`translate(${(a.x+b.x)/2},${(a.y+b.y)/2})`}>
                  <motion.circle r="1.2" fill="#EF4444" opacity="0.25"
                    animate={{ r: [1.2, 2.5, 1.2], opacity: [0.25, 0, 0.25] }}
                    transition={{ duration: 1.2, repeat: Infinity }}
                  />
                  <line x1="-0.6" y1="-0.6" x2="0.6" y2="0.6" stroke="#EF4444" strokeWidth="0.4" strokeLinecap="round" />
                  <line x1="0.6" y1="-0.6" x2="-0.6" y2="0.6" stroke="#EF4444" strokeWidth="0.4" strokeLinecap="round" />
                </g>
              </>
            )}
          </g>
        )
      })}

      {/* ── Alternative path dashed overlay ────────────────────────── */}
      {altPath.length > 1 && (
        <polyline
          points={altPath.map(id => {
            const p = nodePositions.get(id)
            return p ? `${p.x},${p.y}` : ''
          }).filter(Boolean).join(' ')}
          fill="none" stroke="#38BDF8" strokeWidth="0.25"
          strokeDasharray="2 3" opacity="0.4"
        />
      )}

      {/* ── Intersection nodes ─────────────────────────────────────── */}
      {Array.from(nodeMap.values()).map(node => {
        const isOnRoute  = path.includes(node.id)
        const isPending  = node.id === pendingFrom
        const isEmergency = node.isEmergency
        const isStart    = path[0] === node.id
        const isDest     = path[path.length - 1] === node.id

        return (
          <g
            key={node.id}
            transform={`translate(${node.x},${node.y})`}
            onClick={(e) => { e.stopPropagation(); onNodeClick(node.id) }}
            style={{ cursor: 'pointer' }}
          >
            {/* Pulse ring for start/dest */}
            {isStart && (
              <motion.circle r="2.5" fill="none" stroke="#00F0FF" strokeWidth="0.3"
                animate={{ r: [2.5, 4], opacity: [0.8, 0] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              />
            )}
            {isDest && (
              <motion.circle r="2.5" fill="none" stroke="#F59E0B" strokeWidth="0.3"
                animate={{ r: [2.5, 4], opacity: [0.8, 0] }}
                transition={{ duration: 1.5, repeat: Infinity, delay: 0.75 }}
              />
            )}

            {/* Node dot */}
            <motion.circle
              r={isOnRoute ? 1.6 : 1.1}
              fill={
                isEmergency ? '#FF2A5F'
                : isOnRoute ? (emergencyMode ? '#FF2A5F' : '#00F0FF')
                : '#1E293B'
              }
              stroke={
                isEmergency ? '#FF2A5F'
                : isOnRoute ? (emergencyMode ? '#FF2A5F' : '#00F0FF')
                : 'rgba(255,255,255,0.25)'
              }
              strokeWidth="0.3"
              filter={
                isEmergency ? 'url(#siren-red)'
                : isOnRoute ? 'url(#glow-cyan)'
                : undefined
              }
              animate={
                isEmergency ? {
                  stroke: ['#FF2A5F', '#38BDF8', '#FF2A5F'],
                } : {}
              }
              transition={
                isEmergency ? { duration: 0.6, repeat: Infinity } : {}
              }
              whileHover={{ r: isOnRoute ? 2 : 1.4 }}
            />

            {/* Emergency icon (hospital) */}
            {isEmergency && (
              <text textAnchor="middle" dominantBaseline="central"
                fontSize="1.8" fill="#FF2A5F" fontFamily="serif" fontWeight="bold" opacity="0.85">
                +
              </text>
            )}

            {/* Label — only for major nodes */}
            {['central-hub', 'city-hospital', 'tech-park', 'metro-station', 'harbor-bridge'].includes(node.id) && (
              <text
                textAnchor="middle"
                y={3.5}
                fontSize="1.5"
                fill="rgba(148,163,184,0.75)"
                fontFamily="var(--f-mono)"
                style={{ pointerEvents: 'none' }}
              >
                {node.name.split(' ')[0]}
              </text>
            )}
          </g>
        )
      })}

      {/* ── Emergency halo on start node ───────────────────────────── */}
      {emergencyMode && path.length > 0 && (
        <g transform={`translate(${nodePositions.get(path[0])?.x ?? 0},${nodePositions.get(path[0])?.y ?? 0})`}>
          <motion.circle r="3.5" fill="none" stroke="#FF2A5F" strokeWidth="0.3"
            animate={{ r: [3.5, 6], opacity: [0.9, 0], stroke: ['#FF2A5F', '#38BDF8'] }}
            transition={{ duration: 0.8, repeat: Infinity }}
          />
          <motion.circle r="2.5" fill="none" stroke="#38BDF8" strokeWidth="0.25"
            animate={{ r: [2.5, 5], opacity: [0.9, 0], stroke: ['#38BDF8', '#FF2A5F'] }}
            transition={{ duration: 0.8, repeat: Infinity, delay: 0.4 }}
          />
        </g>
      )}

      {/* ── Hero vehicle ────────────────────────────────────────────── */}
      {vehicleCoords && (
        <g transform={`translate(${vehicleCoords.x},${vehicleCoords.y})`}>
          {emergencyMode ? (
            <>
              {/* Ambulance body */}
              <rect x="-1.2" y="-0.7" width="2.4" height="1.4" rx="0.4"
                fill="#FF2A5F" stroke="#fff" strokeWidth="0.15"
              />
              {/* Siren lights */}
              <motion.rect x="-0.8" y="-0.45" width="0.5" height="0.3" rx="0.1" fill="#fff"
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 0.3, repeat: Infinity }}
              />
              <motion.rect x="0.3" y="-0.45" width="0.5" height="0.3" rx="0.1" fill="#38BDF8"
                animate={{ opacity: [0, 1, 0] }}
                transition={{ duration: 0.3, repeat: Infinity }}
              />
            </>
          ) : (
            <>
              {/* Car */}
              <rect x="-1" y="-0.55" width="2" height="1.1" rx="0.35"
                fill="#090D16" stroke="#00F0FF" strokeWidth="0.2"
                filter="url(#glow-cyan)"
              />
              <rect x="-0.7" y="-0.35" width="1.4" height="0.7" rx="0.2"
                fill="rgba(0,240,255,0.15)"
              />
              {/* Headlights glow */}
              <motion.circle r="0.25" fill="#00F0FF" opacity="0.8"
                animate={{ opacity: [0.8, 0.4, 0.8] }}
                transition={{ duration: 0.6, repeat: Infinity }}
              />
            </>
          )}
        </g>
      )}
    </svg>
  )
}
