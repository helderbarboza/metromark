import type { BookmarkNode } from '$lib/types'

/** Shared builders for the seeded demo trees in `demo.ts` and `demo-profiles.ts`. */
export const link = (id: string, title: string, url: string): BookmarkNode => ({ id, title, url })

export const folder = (id: string, title: string, children: BookmarkNode[], folderType?: string): BookmarkNode => ({ id, title, children, folderType })

export const item = (i: string, x: number, y: number, w: number, h: number) => ({ i, x, y, w, h })
