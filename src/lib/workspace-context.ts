import type { TileSize } from '$lib/types'
import { createContext } from 'svelte'

export interface WorkspaceState {
  dragging: boolean
  selectedId: string | null
  reducedMotion: boolean
  originalFavicons: boolean
  tileBackground: boolean
  sizes: readonly TileSize[]
}

/**
 * App-owned workspace state for components deep in the tree (tiles, groups).
 * Set once by the root component as a getter closure so consumers reading it
 * inside `$derived` stay reactive. Without a provider (e.g. in stories),
 * `hasWorkspace()` returns false and consumers must fall back to defaults.
 */
export const [getWorkspace, setWorkspace, hasWorkspace]
  = createContext<(() => WorkspaceState) | undefined>()
