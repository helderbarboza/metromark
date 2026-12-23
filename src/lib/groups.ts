import type { BookmarkNode, GroupMarks } from '$lib/types'
import { indexTree, isFolder } from '$lib/tree'

/** Keeps only `true` entries, so stored data cannot smuggle other values in. */
export function sanitizeGroupMarks(value: unknown): GroupMarks {
  if (value === null || value === undefined || typeof value !== 'object' || Array.isArray(value))
    return {}
  const marks: GroupMarks = {}
  for (const [id, mark] of Object.entries(value)) {
    if (mark === true)
      marks[id] = true
  }
  return marks
}

/**
 * Drops marks for folders that no longer exist, and for containers, which
 * cannot be groups. An empty tree means the load failed or is not ready yet,
 * so it is never pruned.
 */
export function pruneGroupMarks(tree: BookmarkNode[], groups: GroupMarks): GroupMarks {
  if (!tree.length)
    return groups
  const nodes = indexTree(tree)
  const marks: GroupMarks = {}
  for (const id of Object.keys(groups)) {
    const node = nodes.get(id)
    if (node !== undefined && isFolder(node) && node.folderType === undefined)
      marks[id] = true
  }
  return marks
}
