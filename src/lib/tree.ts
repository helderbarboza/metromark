import type { BookmarkNode, GroupView, Snapshot } from '$lib/types'
import { FOLDER_PREVIEW, isLayoutable, orderByLayout, toPreviewCell } from '$lib/folder-preview'
import { effectiveTileSize, reconcileLayout, rowsForGridView, sizeOf } from '$lib/layout-constants'
import { getT } from '$lib/locale'
import { tileFor, tileForFolder } from '$lib/tile'

export const isBookmark = (node: BookmarkNode) => typeof node.url === 'string' && node.type !== 'separator'
export const isFolder = (node: BookmarkNode) => !isBookmark(node) && node.type !== 'separator'
export function flatten(tree: BookmarkNode[]): BookmarkNode[] {
  return tree.flatMap(node => [
    node,
    ...flatten(node.children ?? []),
  ])
}
export function indexTree(tree: BookmarkNode[]): Map<string, BookmarkNode> {
  return new Map(flatten(tree).map(node => [node.id, node]))
}
function isManaged(node: BookmarkNode, nodes: Map<string, BookmarkNode>): boolean {
  const seen = new Set<string>()
  let cursor: BookmarkNode | undefined = node
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.unmodifiable != null)
      return true
    seen.add(cursor.id)
    cursor = cursor.parentId != null
      ? nodes.get(cursor.parentId)
      : undefined
  }
  return false
}
function isRootChild(node: BookmarkNode, rootIds: ReadonlySet<string>): boolean {
  return Boolean(node.folderType) || rootIds.has(node.parentId ?? '')
}
function canModifyWithNodeIndex(node: BookmarkNode, rootIds: ReadonlySet<string>, nodes: Map<string, BookmarkNode>): boolean {
  return Boolean(node.parentId) && !isRootChild(node, rootIds) && !isManaged(node, nodes)
}
export function canModify(node: BookmarkNode, tree: BookmarkNode[], nodes: Map<string, BookmarkNode> = indexTree(tree)): boolean {
  return canModifyWithNodeIndex(node, new Set(tree.map(root => root.id)), nodes)
}
export function canAddTo(node: BookmarkNode, tree: BookmarkNode[], nodes: Map<string, BookmarkNode> = indexTree(tree)): boolean {
  return isFolder(node) && Boolean(node.parentId) && !isManaged(node, nodes)
}

interface FolderDraft {
  node: BookmarkNode
  path: string[]
  rootId: string
  layoutable: BookmarkNode[]
  layout: ReturnType<typeof reconcileLayout>
  ordered: BookmarkNode[]
}

export function projectGroups(snapshot: Snapshot): GroupView[] {
  const nodes = indexTree(snapshot.tree)
  const rootIds = new Set(snapshot.tree.map(root => root.id))
  const rows = rowsForGridView(snapshot.settings?.gridView)
  const marks = snapshot.groups

  function collectFolderDrafts(): FolderDraft[] {
    const drafts: FolderDraft[] = []
    const walk = (node: BookmarkNode, path: string[], rootId: string): void => {
      if (!isFolder(node))
        return
      const currentPath = [...path, node.title || getT().app.untitledFolder()]
      const layoutable = (node.children ?? [])
        .filter(child => isLayoutable(child, marks, marks[node.id] === true))
      const layout = reconcileLayout(layoutable, snapshot.layouts[node.id], snapshot.appearance, rows)
      drafts.push({
        node,
        path: currentPath,
        rootId,
        layoutable,
        layout,
        ordered: orderByLayout(layoutable, layout),
      })
      for (const child of node.children ?? []) {
        if (isFolder(child))
          walk(child, currentPath, rootId)
      }
    }
    for (const root of snapshot.tree) {
      for (const container of root.children ?? []) {
        if (isFolder(container))
          walk(container, [], container.id)
      }
    }
    return drafts
  }

  const drafts = collectFolderDrafts()
  const draftsById = new Map(drafts.map(draft => [draft.node.id, draft]))

  function buildFolderTiles(draft: FolderDraft): Record<string, GroupView['tiles'][string]> {
    const layoutById = new Map(draft.layout.map(entry => [entry.i, entry]))
    return Object.fromEntries(draft.layoutable.map((child): [string, GroupView['tiles'][string]] => {
      const item = layoutById.get(child.id)
      if (isFolder(child)) {
        const tile = tileForFolder(child, snapshot.appearance[child.id])
        tile.writable = !isManaged(child, nodes)
        tile.size = item
          ? sizeOf(item)
          : tile.size
        const childDraft = draftsById.get(child.id)
        const ordered = childDraft
          ? childDraft.ordered
          : []
        tile.preview = ordered.slice(0, FOLDER_PREVIEW[tile.size]).map(node => toPreviewCell(node, snapshot.appearance))
        return [child.id, tile]
      }
      const tile = tileFor(child, snapshot.appearance[child.id])
      tile.writable = !isManaged(child, nodes)
      tile.size = item
        ? sizeOf(item)
        : tile.size
      return [child.id, tile]
    }))
  }

  function buildGroup(draft: FolderDraft): GroupView {
    const { node, path, rootId, layout } = draft
    const siblings = node.parentId != null
      ? nodes.get(node.parentId)?.children ?? []
      : []
    return {
      id: node.id,
      parentId: node.parentId,
      nativeIndex: Math.max(0, siblings.findIndex(child => child.id === node.id)),
      title: node.title,
      path,
      rootId,
      isSystem: isRootChild(node, rootIds),
      mutable: canModifyWithNodeIndex(node, rootIds, nodes),
      writable: !isManaged(node, nodes),
      marked: marks[node.id] === true,
      layout,
      tiles: buildFolderTiles(draft),
    }
  }

  function buildRootBookmarkGroup(root: BookmarkNode): GroupView | null {
    const links = (root.children ?? []).filter(isBookmark)
    if (!links.length)
      return null
    return {
      id: root.id,
      parentId: root.parentId,
      nativeIndex: 0,
      title: '',
      path: [],
      rootId: root.id,
      isSystem: true,
      mutable: false,
      writable: false,
      marked: false,
      layout: reconcileLayout(links, snapshot.layouts[root.id], snapshot.appearance, rows),
      tiles: Object.fromEntries(links.map((node) => {
        const tile = tileFor(node, snapshot.appearance[node.id], snapshot.tree)
        tile.size = effectiveTileSize(tile.size, rows)
        return [node.id, tile]
      })),
    }
  }

  const result: GroupView[] = drafts.map(buildGroup)
  for (const root of snapshot.tree) {
    const group = buildRootBookmarkGroup(root)
    if (group)
      result.unshift(group)
  }
  return result
}
export const countBookmarks = (node: BookmarkNode) => flatten([node]).filter(isBookmark).length
