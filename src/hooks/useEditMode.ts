import { useState, useCallback, useRef } from 'react'
import type { Graph, Intersection, Road, TrafficLevel } from '../engine/graph'

interface EditState {
  enabled: boolean
  addingNode: boolean
  pendingFrom: string | null
}

export function useEditMode(graph: Graph, onGraphChange: (g: Graph) => void) {
  const [edit, setEdit] = useState<EditState>({
    enabled: false,
    addingNode: false,
    pendingFrom: null,
  })

  const nodeCounter = useRef(1)

  const setTraffic = useCallback((roadId: string, level: TrafficLevel) => {
    const road = graph.roads.find(r => r.id === roadId)
    if (road) {
      road.trafficLevel = level
      onGraphChange({ ...graph, roads: [...graph.roads] })
    }
  }, [graph, onGraphChange])

  const addNodeAt = useCallback((x: number, y: number) => {
    const id = `edit-node-${nodeCounter.current++}`
    const name = `Point ${nodeCounter.current - 1}`
    const node: Intersection = { id, name, x, y }
    graph.intersections.set(id, node)
    onGraphChange({ ...graph, intersections: new Map(graph.intersections) })
  }, [graph, onGraphChange])

  const startConnect = useCallback((fromId: string) => {
    setEdit(e => ({ ...e, pendingFrom: fromId }))
  }, [])

  const finishConnect = useCallback((toId: string) => {
    if (!edit.pendingFrom || edit.pendingFrom === toId) {
      setEdit(e => ({ ...e, pendingFrom: null }))
      return
    }
    const existing = graph.roads.find(r =>
      (r.from === edit.pendingFrom && r.to === toId) ||
      (r.from === toId && r.to === edit.pendingFrom)
    )
    if (!existing) {
      graph.roads.push({
        id: `edit-road-${Date.now()}`,
        from: edit.pendingFrom,
        to: toId,
        distance: 1.5,
        trafficLevel: 'low',
      })
      onGraphChange({ ...graph, roads: [...graph.roads] })
    }
    setEdit(e => ({ ...e, pendingFrom: null }))
  }, [edit.pendingFrom, graph, onGraphChange])

  const toggleEdit = useCallback(() => {
    setEdit(e => ({ ...e, enabled: !e.enabled, addingNode: false, pendingFrom: null }))
  }, [])

  return { edit, setEdit, setTraffic, addNodeAt, startConnect, finishConnect, toggleEdit }
}
