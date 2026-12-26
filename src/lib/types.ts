import type { Settings } from '$lib/config'
import type { Layout } from '@snapgridjs/core'

export type { Layout, LayoutItem } from '@snapgridjs/core'

export type TileSize = 'small' | 'medium' | 'wide' | 'large'
type TileKind = 'bookmark' | 'folder'
export interface BookmarkTileDef {
  title: string
  colorIndex: number
  color?: string
  badge?: string | number
  url?: string
}
/** One preview cell inside a folder tile. Rendered read-only; not interactive. */
export interface PreviewCell {
  id: string
  kind: TileKind
  title: string
  url?: string
  colorIndex?: number
  color?: string
}

export interface BookmarkNode {
  id: string
  parentId?: string
  index?: number
  title: string
  url?: string
  type?: 'bookmark' | 'folder' | 'separator'
  folderType?: string
  unmodifiable?: string
  syncing?: boolean
  children?: BookmarkNode[]
}
export interface CreateNode {
  parentId: string
  title?: string
  url?: string
  index?: number
  type?: 'separator'
}
export interface Appearance { size?: TileSize, colorIndex?: number, color?: string }
export type { Settings }
export interface HistoryNodeState {
  parentId?: string
  title: string
  url?: string
  type?: 'bookmark' | 'folder' | 'separator'
  path: string[]
}
export interface HistoryNodeChange {
  before?: HistoryNodeState
  after?: HistoryNodeState
}
export interface HistoryOrderChange {
  before: string[]
  after: string[]
}
export interface HistoryLocalChange {
  before?: unknown
  after?: unknown
}
export interface HistoryDiff {
  nodes: Record<string, HistoryNodeChange>
  orders: Record<string, HistoryOrderChange>
  local: Partial<Record<'appearance' | 'layouts' | 'dockLayouts' | 'groups', Record<string, HistoryLocalChange>>>
}
export interface HistoryEntry {
  id: string
  label: string
  createdAt: number
  diff: HistoryDiff
  ids: Record<string, string>
  pending?: 'undo' | 'redo'
}
export interface HistoryStore {
  schema: 2
  entries: HistoryEntry[]
  cursor: number
}
/** Folder IDs that render as groups. A group is one marked folder. */
export type GroupMarks = Record<string, true>
export interface AppData {
  schema: 2
  appearance: Record<string, Appearance>
  layouts: Record<string, Layout>
  dockLayouts: Record<string, Layout>
  groups: GroupMarks
  settings: Settings
}
export interface HistorySummary {
  id: string
  label: string
}
export interface Snapshot {
  tree: BookmarkNode[]
  appearance: Record<string, Appearance>
  layouts: Record<string, Layout>
  groups: GroupMarks
  settings: Settings
  undos: HistorySummary[]
  redos: HistorySummary[]
  revision: number
  mode: 'preview' | 'extension'
}
export interface BookmarkTileView extends BookmarkTileDef {
  id: string
  kind: 'bookmark'
  url: string
  domain: string
  size: TileSize
  writable: boolean
}
export interface FolderTileView {
  id: string
  kind: 'folder'
  title: string
  size: TileSize
  writable: boolean
  colorIndex: number
  color?: string
  preview: PreviewCell[]
}
export type TileView = BookmarkTileView | FolderTileView
export interface GroupView {
  id: string
  parentId?: string
  nativeIndex: number
  title: string
  path: string[]
  rootId: string
  isSystem: boolean
  mutable: boolean
  writable: boolean
  marked: boolean
  layout: Layout
  tiles: Record<string, TileView>
}
export type Command
  = | { type: 'bookmark.create', parentId: string, title: string, url: string, colorIndex?: number, color?: string }
    | { type: 'folder.create', parentId: string, title: string, colorIndex?: number, color?: string }
    | { type: 'node.update', id: string, title: string, url?: string }
    | { type: 'node.move', id: string, parentId: string, index?: number }
    | { type: 'group.set', id: string, marked: boolean }
    | { type: 'group.rename', id: string, title: string }
    | { type: 'group.extract', tileId: string, parentId: string, index: number }
    | { type: 'node.remove', id: string }
    | { type: 'tile.appearance', id: string, patch: Appearance }
    | { type: 'layout.commit', layouts: Record<string, Layout> }
    | { type: 'layout.reset' }
    | { type: 'factory.reset' }
    | { type: 'settings.update', patch: Partial<Settings> }
    | { type: 'undo', id: string }
    | { type: 'redo', id: string }
export interface Notice { message: string, undoId?: string, tone?: 'success' | 'error' | 'info', actionLabel?: string }
export interface CommandResult {
  snapshot: Snapshot
  notice?: Notice
  changed: boolean
}
export interface BookmarkPort {
  getTree: () => Promise<BookmarkNode[]>
  create: (details: CreateNode) => Promise<BookmarkNode>
  update: (id: string, changes: { title: string, url?: string }) => Promise<BookmarkNode>
  move: (id: string, destination: { parentId: string, index?: number }) => Promise<BookmarkNode>
  remove: (id: string, recursive: boolean) => Promise<void>
  onChange: (listener: () => void) => () => void
}
export interface PersistencePort {
  read: () => Promise<AppData | undefined>
  write: (data: AppData) => Promise<void>
  readHistory?: () => Promise<HistoryStore | undefined>
  writeHistory?: (history: HistoryStore) => Promise<void>
}
export interface Client {
  mode: 'preview' | 'extension'
  initialSettings: () => Promise<Settings>
  snapshot: () => Promise<Snapshot>
  execute: (command: Command) => Promise<CommandResult>
  subscribe: (listener: (snapshot: Snapshot) => void) => () => void
  open: (url: string, disposition: 'tab' | 'window') => Promise<void>
  resetPreview?: () => Promise<Snapshot>
  dispose: () => void
}
