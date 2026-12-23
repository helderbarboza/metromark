import type { BookmarkNode, GroupMarks, GroupView } from '$lib/types'
import { indexTree, isFolder } from '$lib/tree'

/**
 * The current folder, then its marked direct children in native order.
 * Groups are one level. A marked folder inside a group is a plain tile.
 */
export function groupSequence(
  current: GroupView | undefined,
  tree: BookmarkNode[],
  groups: GroupView[],
): GroupView[] {
  if (!current)
    return []
  const nodes = indexTree(tree)
  const byId = new Map(groups.map(group => [group.id, group]))
  const children = (nodes.get(current.id)?.children ?? [])
    .map(child => byId.get(child.id))
    .filter((group): group is GroupView => group?.marked === true)
  return [current, ...children]
}

/**
 * Drops the current group when it has no tiles and other groups follow.
 * A truly empty folder keeps its group, so the empty state and add button stay.
 */
export function boardSequence(sequence: GroupView[]): GroupView[] {
  return sequence.length > 1 && sequence[0].layout.length === 0
    ? sequence.slice(1)
    : sequence
}

/** Folder IDs under `currentId`, including itself, in depth-first order. */
export function subtreeFolderIds(currentId: string, tree: BookmarkNode[]): string[] {
  const nodes = indexTree(tree)
  const ids: string[] = []
  const walk = (id: string) => {
    ids.push(id)
    for (const child of nodes.get(id)?.children ?? []) {
      if (isFolder(child))
        walk(child.id)
    }
  }
  walk(currentId)
  return ids
}

/** The first browser container under a root, such as Bookmarks Bar. */
export function firstContainerOfRoot(tree: BookmarkNode[], rootId: string): string {
  const root = tree.find(node => node.id === rootId) ?? tree[0]
  return (root?.children ?? []).find(isFolder)?.id ?? ''
}

export function firstContainer(tree: BookmarkNode[]): string {
  return firstContainerOfRoot(tree, tree[0]?.id ?? '')
}

/** The closest ancestor that is a plain folder or a container. Marked folders are skipped. */
export function plainAncestorOf(
  tree: BookmarkNode[],
  marks: GroupMarks,
  id: string,
): string | undefined {
  const nodes = indexTree(tree)
  const rootIds = new Set(tree.map(root => root.id))
  const seen = new Set<string>()
  let cursor = nodes.get(id)?.parentId
  while (cursor !== undefined && !seen.has(cursor)) {
    seen.add(cursor)
    const node = nodes.get(cursor)
    if (!node || rootIds.has(node.id))
      return undefined
    if (isFolder(node) && (node.folderType !== undefined || marks[node.id] !== true))
      return node.id
    cursor = node.parentId
  }
  return undefined
}

/** Last location, falling back to a plain ancestor or the first container. */
export function resolveStartFolder(
  tree: BookmarkNode[],
  marks: GroupMarks,
  savedId: string,
): string {
  const saved = savedId
    ? indexTree(tree).get(savedId)
    : undefined
  if (!saved || !isFolder(saved))
    return firstContainer(tree)
  if (saved.folderType !== undefined)
    return saved.id
  if (saved.parentId === undefined)
    return firstContainer(tree)
  if (marks[saved.id] === true)
    return plainAncestorOf(tree, marks, saved.id) ?? firstContainer(tree)
  return saved.id
}

export interface FolderCrumb {
  id: string
  title: string
}

/** The path below the browser container, ending with the folder itself. */
export function folderCrumbs(tree: BookmarkNode[], id: string): FolderCrumb[] {
  const nodes = indexTree(tree)
  const node = nodes.get(id)
  if (!node || !isFolder(node))
    return []
  const rootIds = new Set(tree.map(root => root.id))
  const crumbs: FolderCrumb[] = []
  const seen = new Set<string>()
  let cursor: BookmarkNode | undefined = node
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    crumbs.unshift({ id: cursor.id, title: cursor.title })
    if (cursor.folderType !== undefined || rootIds.has(cursor.parentId ?? ''))
      break
    cursor = cursor.parentId != null
      ? nodes.get(cursor.parentId)
      : undefined
  }
  return crumbs.slice(1)
}

export interface TrailOption {
  id: string
  title: string
}

export interface TrailSegment {
  id: string
  title: string
  navigable: boolean
  options: TrailOption[]
}

/** Folder tiles in a group. Marked folders are never tiles, so these are plain folders. */
export function plainChildFolders(group: GroupView | undefined): TrailOption[] {
  if (!group)
    return []
  const options: TrailOption[] = []
  for (const item of group.layout) {
    const tile = group.tiles[item.i]
    if (tile?.kind === 'folder')
      options.push({ id: tile.id, title: tile.title })
  }
  return options
}
