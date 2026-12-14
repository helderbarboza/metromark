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

export const [getWorkspace, setWorkspace, hasWorkspace]
  = createContext<(() => WorkspaceState) | undefined>()
