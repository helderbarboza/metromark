import type { TileSize } from '$lib/types'

/**
 * Props shared by TileShell and the concrete tiles (BookmarkTile, FolderTile).
 * Keep these names stable: GridTile, MetroGroup and the stories pass them.
 */
export interface CommonTileProps {
  size: TileSize
  selected?: boolean
  revealed?: boolean
  draggable?: boolean
  tileBackground?: boolean
  class?: string
  style?: string
  dataTestId?: string
  dataGridId?: string
  dataTileId?: string
  dataDragging?: boolean
  attach?: (node: HTMLElement) => void | (() => void)
  ariaLabel?: string
  ariaRoleDescription?: string
  tooltip?: string
  onresize?: (size: TileSize) => void
  onclick?: (event: MouseEvent) => void
  onpointerdown?: (event: PointerEvent) => void
  onpointermove?: (event: PointerEvent) => void
  onpointerup?: (event: PointerEvent) => void
  onpointercancel?: (event: PointerEvent) => void
}

/** Colors handed to the shell's `content` snippet so children do not re-resolve them. */
export interface TileContentArgs {
  bg: string
  fg: string
}
