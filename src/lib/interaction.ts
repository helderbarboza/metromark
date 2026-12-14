export const REVEAL_PX = 10
export const DRAG_PX = 24

export interface Point {
  x: number
  y: number
}

export type CrossSlideState = 'idle' | 'armed' | 'dragging' | 'panning'
export type ReleaseOutcome = 'open' | 'select' | 'ignore'

export interface Gesture {
  origin: Point
  state: CrossSlideState
}

export const startGesture = (origin: Point): Gesture => ({ origin, state: 'idle' })

export function crossSlideState(gesture: Gesture, point: Point): CrossSlideState {
  const dx = point.x - gesture.origin.x
  const dy = point.y - gesture.origin.y
  const distance = Math.hypot(dx, dy)
  if (distance < REVEAL_PX)
    return 'idle'
  if (Math.abs(dx) > Math.abs(dy))
    return 'panning'
  return distance >= DRAG_PX
    ? 'dragging'
    : 'armed'
}

export function advanceGesture(gesture: Gesture, point: Point): Gesture {
  if (gesture.state === 'panning' || gesture.state === 'dragging')
    return gesture
  const state = crossSlideState(gesture, point)
  return state === gesture.state
    ? gesture
    : { ...gesture, state }
}

export function releaseOutcome(gesture: Gesture): ReleaseOutcome {
  if (gesture.state === 'armed')
    return 'select'
  if (gesture.state === 'idle')
    return 'open'
  return 'ignore'
}

export function toggleSelection(current: string | null, id: string): string | null {
  return current === id
    ? null
    : id
}
