import type { BookmarkNode } from '$lib/types'

export const link = (id: string, title: string, url: string): BookmarkNode => ({ id, title, url })

export const folder = (id: string, title: string, children: BookmarkNode[], folderType?: string): BookmarkNode => ({ id, title, children, folderType })

export const item = (i: string, x: number, y: number, w: number, h: number) => ({ i, x, y, w, h })
