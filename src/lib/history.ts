import type {
  Appearance,
  BookmarkNode,
  BookmarkPort,
  GroupMarks,
  HistoryDiff,
  HistoryEntry,
  HistoryLocalChange,
  HistoryNodeChange,
  HistoryNodeState,
  HistoryOrderChange,
  HistoryStore,
  Layout,
} from '$lib/types'
import { flatten } from '$lib/tree'

export const HISTORY_SCHEMA = 2
export const HISTORY_MAX_ENTRIES = 20
export const HISTORY_MAX_BYTES = 1_000_000

export interface HistoryState {
  tree: BookmarkNode[]
  appearance: Record<string, Appearance>
  layouts: Record<string, Layout>
  dockLayouts: Record<string, Layout>
  groups: GroupMarks
}

export interface LocalMaps {
  appearance: Record<string, Appearance>
  layouts: Record<string, Layout>
  dockLayouts: Record<string, Layout>
  groups: GroupMarks
}

export interface HistoryApplyResult {
  applied: number
  skipped: number
  ids: Record<string, string>
}

export interface HistoryApplyPort {
  bookmarks: Pick<BookmarkPort, 'getTree' | 'create' | 'update' | 'move' | 'remove'>
  local: LocalMaps
  destination: (ancestors: string[]) => string | undefined
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

const LOCAL_KEYS = [
  'appearance',
  'layouts',
  'dockLayouts',
  'groups',
] as const
type LocalKey = (typeof LOCAL_KEYS)[number]

function localMapOf(state: HistoryState, key: LocalKey): Record<string, unknown> {
  return key === 'appearance'
    ? state.appearance
    : state[key]
}

function localMapOfPort(port: HistoryApplyPort, key: string): Record<string, unknown> | undefined {
  if (key === 'appearance')
    return port.local.appearance
  if (key === 'layouts')
    return port.local.layouts
  if (key === 'dockLayouts')
    return port.local.dockLayouts
  if (key === 'groups')
    return port.local.groups
  return undefined
}

function isLayout(value: unknown): value is Layout {
  return Array.isArray(value)
}

function mergeLayoutItems(
  currentValue: unknown,
  sourceValue: unknown,
  targetValue: unknown,
  ids: Record<string, string>,
  index: Map<string, BookmarkNode>,
): Layout | undefined {
  const current = isLayout(currentValue)
    ? currentValue
    : []
  const source = isLayout(sourceValue)
    ? sourceValue
    : []
  const target = isLayout(targetValue)
    ? targetValue
    : []
  const targetIds = new Set(target.map(item => resolveId(ids, item.i)))
  const next = current.filter((item) => {
    const inSource = source.some(sourceItem => resolveId(ids, sourceItem.i) === item.i)
    return !inSource || targetIds.has(item.i)
  })
  for (const item of target) {
    const itemId = resolveId(ids, item.i)
    if (!index.has(itemId))
      continue
    const at = next.findIndex(entry => entry.i === itemId)
    if (at >= 0)
      next[at] = { ...item, i: itemId }
    else
      next.push({ ...item, i: itemId })
  }
  if (next.length === 0 && currentValue === undefined)
    return undefined
  return next
}

function pathsOf(tree: BookmarkNode[]): Map<string, string[]> {
  const paths = new Map<string, string[]>()
  const walk = (nodes: BookmarkNode[], ancestors: string[]) => {
    for (const node of nodes) {
      paths.set(node.id, ancestors)
      if (node.children)
        walk(node.children, [node.id, ...ancestors])
    }
  }
  walk(tree, [])
  return paths
}

function nodeState(node: BookmarkNode, paths: Map<string, string[]>): HistoryNodeState {
  return {
    parentId: node.parentId,
    title: node.title,
    url: node.url,
    type: node.type,
    path: paths.get(node.id) ?? [],
  }
}

function sameNodeState(a: HistoryNodeState | undefined, b: HistoryNodeState | undefined): boolean {
  if (!a || !b)
    return a === b
  return a.parentId === b.parentId
    && a.title === b.title
    && a.url === b.url
    && a.type === b.type
}

function childLists(tree: BookmarkNode[]): Map<string, string[]> {
  const lists = new Map<string, string[]>()
  for (const node of flatten(tree)) {
    if (node.children)
      lists.set(node.id, node.children.map(child => child.id))
  }
  return lists
}

/**
 * Compares two states and keeps only what changed.
 * Nodes carry their presence, properties and placement. Orders carry child
 * lists. Local maps carry appearance and layouts.
 */
export function diffHistoryState(before: HistoryState, after: HistoryState): HistoryDiff | undefined {
  const beforeIndex = new Map(flatten(before.tree).map(node => [node.id, node]))
  const afterIndex = new Map(flatten(after.tree).map(node => [node.id, node]))
  const beforePaths = pathsOf(before.tree)
  const afterPaths = pathsOf(after.tree)
  const nodes: Record<string, HistoryNodeChange> = {}
  for (const id of new Set([
    ...beforeIndex.keys(),
    ...afterIndex.keys(),
  ])) {
    const oldNode = beforeIndex.get(id)
    const newNode = afterIndex.get(id)
    const change: HistoryNodeChange = {
      before: oldNode
        ? nodeState(oldNode, beforePaths)
        : undefined,
      after: newNode
        ? nodeState(newNode, afterPaths)
        : undefined,
    }
    if (!sameNodeState(change.before, change.after))
      nodes[id] = change
  }
  const beforeOrders = childLists(before.tree)
  const afterOrders = childLists(after.tree)
  const orders: Record<string, HistoryOrderChange> = {}
  for (const id of new Set([
    ...beforeOrders.keys(),
    ...afterOrders.keys(),
  ])) {
    const oldOrder = beforeOrders.get(id) ?? []
    const newOrder = afterOrders.get(id) ?? []
    if (!sameJson(oldOrder, newOrder))
      orders[id] = { before: oldOrder, after: newOrder }
  }
  const local: HistoryDiff['local'] = {}
  for (const key of LOCAL_KEYS) {
    const oldMap = localMapOf(before, key)
    const newMap = localMapOf(after, key)
    const changes: Record<string, HistoryLocalChange> = {}
    for (const id of new Set([
      ...Object.keys(oldMap),
      ...Object.keys(newMap),
    ])) {
      if (!sameJson(oldMap[id], newMap[id]))
        changes[id] = { before: oldMap[id], after: newMap[id] }
    }
    if (Object.keys(changes).length > 0)
      local[key] = changes
  }
  if (Object.keys(nodes).length === 0 && Object.keys(orders).length === 0 && Object.keys(local).length === 0)
    return undefined
  return { nodes, orders, local }
}

export function historyEntrySize(entry: HistoryEntry): number {
  return JSON.stringify(entry).length
}

export function sanitizeHistory(value: HistoryStore | undefined): HistoryStore {
  if (!value || value.schema !== HISTORY_SCHEMA || !Array.isArray(value.entries))
    return { schema: HISTORY_SCHEMA, entries: [], cursor: 0 }
  const entries = value.entries.filter((entry: HistoryEntry) =>
    typeof entry.id === 'string'
    && typeof entry.label === 'string'
    && typeof entry.diff === 'object'
    && entry.diff !== null
    && typeof entry.ids === 'object'
    && entry.ids !== null,
  )
  const cursor = Math.max(0, Math.min(Number.isInteger(value.cursor)
    ? value.cursor
    : entries.length, entries.length))
  return { schema: HISTORY_SCHEMA, entries, cursor }
}

function depthOf(state: HistoryNodeState): number {
  return state.path.length
}

function resolveId(ids: Record<string, string>, id: string): string {
  return ids[id] ?? id
}

function indexOfTree(tree: BookmarkNode[]): Map<string, BookmarkNode> {
  return new Map(flatten(tree).map(node => [node.id, node]))
}

function matchesSource(
  node: BookmarkNode | undefined,
  source: HistoryNodeState | undefined,
  ignoreParent = false,
): boolean {
  if (!node || !source)
    return false
  return (ignoreParent || node.parentId === source.parentId)
    && node.title === source.title
    && node.url === source.url
    && node.type === source.type
}

/**
 * Applies one direction of a diff.
 * 'undo' restores the before state, 'redo' restores the after state.
 * A change is applied only when the current value still matches the state
 * that the recorded action produced. Otherwise it is skipped, never
 * overwritten.
 */
export async function applyHistoryDiff(
  diff: HistoryDiff,
  direction: 'undo' | 'redo',
  port: HistoryApplyPort,
  ids: Record<string, string>,
): Promise<HistoryApplyResult> {
  const targetKey = direction === 'undo'
    ? 'before'
    : 'after'
  const sourceKey = direction === 'undo'
    ? 'after'
    : 'before'
  const tree = await port.bookmarks.getTree()
  const index = indexOfTree(tree)
  let applied = 0
  let skipped = 0

  const entries = Object.entries(diff.nodes)
    .map(([id, change]) => ({
      id,
      change,
      target: change[targetKey],
      source: change[sourceKey],
    }))
    .sort((a, b) => {
      const aDepth = a.target ?? a.source
      const bDepth = b.target ?? b.source
      return (aDepth
        ? depthOf(aDepth)
        : 0) - (bDepth
        ? depthOf(bDepth)
        : 0)
    })

  const removed = new Set<string>()

  for (const { id, target, source } of entries) {
    if (target)
      continue
    const currentId = resolveId(ids, id)
    if (removed.has(currentId))
      continue
    const node = index.get(currentId)
    if (!node) {
      skipped++
      continue
    }
    if (!matchesSource(node, source, ids[id] !== undefined)) {
      skipped++
      continue
    }
    await port.bookmarks.remove(currentId, (node.children?.length ?? 0) > 0)
    const oldParent = node.parentId === undefined
      ? undefined
      : index.get(node.parentId)
    if (oldParent?.children) {
      index.set(oldParent.id, {
        ...oldParent,
        children: oldParent.children.filter(child => child.id !== currentId),
      })
    }
    for (const child of flatten([node])) {
      index.delete(child.id)
      removed.add(child.id)
    }
    applied++
  }

  for (const { id, target, source } of entries) {
    if (!target)
      continue
    let currentId = resolveId(ids, id)
    let node = index.get(currentId)
    if (!node) {
      const parentId = target.parentId === undefined
        ? undefined
        : resolveId(ids, target.parentId)
      const ancestors = target.path.map(ancestor => resolveId(ids, ancestor))
      if (parentId !== undefined)
        ancestors.unshift(parentId)
      const destination = parentId !== undefined && index.has(parentId)
        ? parentId
        : port.destination(ancestors)
      if (destination === undefined) {
        skipped++
        continue
      }
      node = await port.bookmarks.create({
        parentId: destination,
        title: target.title,
        ...(target.url !== undefined
          ? { url: target.url }
          : {}),
        ...(target.type === 'separator'
          ? { type: 'separator' as const }
          : {}),
      })
      ids[id] = node.id
      currentId = node.id
      const createdParent = index.get(destination)
      if (createdParent?.children) {
        index.set(destination, {
          ...createdParent,
          children: [...createdParent.children, node],
        })
      }
      index.set(node.id, target.url === undefined
        ? { ...node, children: node.children ?? [] }
        : node)
      applied++
      continue
    }
    if (target.parentId !== undefined && node.parentId !== target.parentId) {
      const desiredParent = resolveId(ids, target.parentId)
      if (node.parentId === source?.parentId && index.has(desiredParent)) {
        const moved = await port.bookmarks.move(node.id, { parentId: desiredParent })
        const oldParent = index.get(node.parentId!)
        if (oldParent?.children) {
          index.set(oldParent.id, {
            ...oldParent,
            children: oldParent.children.filter(child => child.id !== currentId),
          })
        }
        const newParent = index.get(desiredParent)
        if (newParent) {
          index.set(desiredParent, {
            ...newParent,
            children: [
              ...(newParent.children ?? []),
              moved,
            ],
          })
        }
        index.set(node.id, { ...node, parentId: moved.parentId })
        applied++
      }
      else {
        skipped++
      }
      node = index.get(currentId)
    }
    if (node && (node.title !== target.title || node.url !== target.url)) {
      if (node.title === source?.title && node.url === source?.url) {
        const updated = await port.bookmarks.update(node.id, {
          title: target.title,
          ...(target.url !== undefined
            ? { url: target.url }
            : {}),
        })
        index.set(node.id, updated)
        applied++
      }
      else {
        skipped++
      }
    }
  }

  const orderEntries = Object.entries(diff.orders)
    .map(([parentId, order]) => ({
      parentId,
      order,
      parent: index.get(resolveId(ids, parentId)),
    }))
    .filter((entry): entry is { parentId: string, order: HistoryOrderChange, parent: BookmarkNode } => entry.parent !== undefined)
  for (const { parentId, order } of orderEntries) {
    const resolvedParent = resolveId(ids, parentId)
    const parent = index.get(resolvedParent)
    if (!parent?.children)
      continue
    const targetOrder = order[targetKey]
      .map(id => resolveId(ids, id))
      .filter(id => parent.children?.some(child => child.id === id))
    const sourceOrder = order[sourceKey].map(id => resolveId(ids, id)).filter(id => index.has(id))
    const currentOrder = parent.children.map(child => child.id)
    if (sameJson(currentOrder, targetOrder))
      continue
    const sourceIds = new Set(sourceOrder)
    if (!sameJson(currentOrder.filter(id => sourceIds.has(id)), sourceOrder)) {
      skipped++
      continue
    }
    for (const [position, id] of targetOrder.entries()) {
      const children = index.get(resolvedParent)?.children ?? []
      if (children[position]?.id === id)
        continue
      const currentIndex = children.findIndex(child => child.id === id)
      if (currentIndex === -1)
        continue
      const targetIndex = position > currentIndex
        ? position + 1
        : position
      const moved = await port.bookmarks.move(id, { parentId: resolvedParent, index: targetIndex })
      const without = children.filter(child => child.id !== id)
      without.splice(position, 0, moved)
      index.set(resolvedParent, {
        ...index.get(resolvedParent)!,
        children: without,
      })
      applied++
    }
  }

  for (const [key, changes] of Object.entries(diff.local)) {
    const localKey = LOCAL_KEYS.find(candidate => candidate === key)
    const map = localKey === undefined
      ? undefined
      : localMapOfPort(port, localKey)
    if (localKey === undefined || map === undefined)
      continue
    for (const [id, change] of Object.entries(changes)) {
      const resolved = resolveId(ids, id)
      if (localKey === 'groups') {
        const target = change[targetKey]
        const source = change[sourceKey]
        const current = map[resolved]
        if (sameJson(current, target))
          continue
        if (!sameJson(current, source)) {
          skipped++
          continue
        }
        if (target === undefined)
          delete map[resolved]
        else
          map[resolved] = target
        applied++
        continue
      }
      if (localKey !== 'appearance') {
        const merged = mergeLayoutItems(map[resolved], change[sourceKey], change[targetKey], ids, index)
        if (merged !== undefined) {
          map[resolved] = merged
          applied++
        }
        continue
      }
      const target = change[targetKey]
      const source = change[sourceKey]
      const current = map[resolved]
      if (target !== undefined && sameJson(current, target))
        continue
      if (target === undefined) {
        if (current !== undefined && sameJson(current, source)) {
          delete map[resolved]
          applied++
        }
        else {
          skipped++
        }
      }
      else if (current === undefined || sameJson(current, source)) {
        map[resolved] = structuredClone(target)
        applied++
      }
      else {
        skipped++
      }
    }
  }

  return { applied, skipped, ids }
}
