import type { TileSize } from '$lib/types'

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

export interface TileContentArgs {
  bg: string
  fg: string
}
