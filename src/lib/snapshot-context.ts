import type { Snapshot } from '$lib/types'
import { createContext } from 'svelte'

export const [getSnapshot, setSnapshot]
  = createContext<() => Snapshot | null>()

export function requireSnapshot(): () => Snapshot {
  const read = getSnapshot()
  return () => {
    const snapshot = read()
    if (!snapshot)
      throw new Error('Snapshot is not available in this context')
    return snapshot
  }
}
