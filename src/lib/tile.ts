import type { Appearance, BookmarkNode, BookmarkTileView, FolderTileView } from '$lib/types'
import { APPEARANCE_DEFAULTS } from '$lib/config'
import { getT } from '$lib/locale'
import { hashColorIndex, website } from '$lib/tree-utils.js'
import { canModify } from '$lib/tree.js'

export function tileFor(node: BookmarkNode, appearance: Appearance = {}, tree?: BookmarkNode[]): BookmarkTileView {
  const site = website(node.url ?? '')
  return {
    id: node.id,
    kind: 'bookmark',
    title: node.title || site.domain,
    url: node.url ?? '',
    domain: site.domain,
    size: appearance.size ?? APPEARANCE_DEFAULTS.size,
    colorIndex: appearance.colorIndex ?? site.colorIndex,
    color: appearance.color,
    writable: tree
      ? canModify(node, tree)
      : true,
  }
}

export function tileForFolder(node: BookmarkNode, appearance: Appearance = {}, tree?: BookmarkNode[]): FolderTileView {
  return {
    id: node.id,
    kind: 'folder',
    title: node.title || getT().app.untitledFolder(),
    size: appearance.size ?? APPEARANCE_DEFAULTS.size,
    writable: tree
      ? canModify(node, tree)
      : true,
    colorIndex: appearance.colorIndex ?? hashColorIndex(node.id),
    color: appearance.color,
    preview: [],
  }
}
