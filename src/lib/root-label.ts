import type { BookmarkNode } from '$lib/types'
import { getT } from '$lib/locale'

export function rootLabel(node: BookmarkNode | undefined): string {
  if (!node)
    return ''
  const t = getT()
  switch (node.folderType) {
    case 'bookmarks-bar':
      return t.roots.bookmarksBar()
    case 'toolbar':
      return t.roots.bookmarksToolbar()
    case 'other':
    case 'unfiled':
      return t.roots.otherBookmarks()
    case 'mobile':
      return t.roots.mobileBookmarks()
    case 'menu':
      return t.roots.bookmarksMenu()
    case undefined:
      return node.title
    default:
      return node.title
  }
}
