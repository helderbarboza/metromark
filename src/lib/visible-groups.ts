import type { GridView } from '$lib/layout'
import type { BookmarkNode, GroupView, Snapshot } from '$lib/types'
import { subtreeFolderIds } from '$lib/group-sequence'
import { reconcileLayout, rowsForGridView } from '$lib/layout'

/**
 * Searches the current folder's whole subtree, in tree order.
 * A group whose own title matches keeps all of its tiles. Otherwise only
 * matching tiles remain. Groups with no match are hidden.
 */
export function searchGroups(
  groups: GroupView[],
  tree: BookmarkNode[],
  currentId: string,
  normalizedQuery: string,
  appearance: Snapshot['appearance'],
  gridView?: GridView,
): GroupView[] {
  if (!normalizedQuery)
    return []
  const rows = rowsForGridView(gridView)
  const byId = new Map(groups.map(group => [group.id, group]))
  return subtreeFolderIds(currentId, tree)
    .map(id => byId.get(id))
    .filter((group): group is GroupView => Boolean(group))
    .flatMap((group) => {
      const matchesTitle = group.title.toLowerCase().includes(normalizedQuery)
      const matching = Object.values(group.tiles).filter((tile) => {
        if (matchesTitle)
          return true
        return `${tile.title} ${tile.kind === 'bookmark'
          ? tile.url
          : ''}`
          .toLowerCase()
          .includes(normalizedQuery)
      })
      if (!matching.length)
        return []
      const sizes = Object.fromEntries(
        matching.map(tile => [
          tile.id,
          { ...appearance[tile.id], size: tile.size },
        ]),
      )
      return [
        {
          ...group,
          layout: reconcileLayout(
            matching.map(tile => ({
              id: tile.id,
              title: tile.title,
              url: tile.kind === 'bookmark'
                ? tile.url
                : undefined,
            })),
            [],
            sizes,
            rows,
          ),
        },
      ]
    })
}
