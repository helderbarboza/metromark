import type { Command } from '$lib/types'
import { MemoryBookmarks, MemoryPersistence } from '$lib/adapters/memory'
import { SETTINGS_DEFAULTS } from '$lib/config'
import { BookmarkCoordinator } from '$lib/coordinator'
import { demoData, demoTree } from '$lib/demo'
import { flatten, indexTree, isBookmark, projectGroups } from '$lib/tree'
import * as v from 'valibot'
import { afterEach, describe, expect, it, vi } from 'vitest'

function untrustedCommand(value: unknown): Command {
  return v.parse(v.custom<Command>(() => true), JSON.parse(JSON.stringify(value)))
}

const coordinators: BookmarkCoordinator[] = []
function fixture() {
  const bookmarks = new MemoryBookmarks(demoTree())
  const storage = new MemoryPersistence(demoData())
  const coordinator = new BookmarkCoordinator(bookmarks, storage, SETTINGS_DEFAULTS, 'preview')
  coordinators.push(coordinator)
  return { bookmarks, storage, coordinator }
}
afterEach(() => {
  for (const coordinator of coordinators.splice(0)) coordinator.dispose()
  vi.useRealTimers()
})

describe('commands and synchronization', () => {
  it('edits the browser bookmark and safely undoes the edit', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'node.update',
      id: 'steam',
      title: 'Design files',
      url: 'https://store.steampowered.com/files',
    })
    expect(indexTree(result.snapshot.tree).get('steam')?.title).toBe('Design files')
    const restored = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(indexTree(restored.snapshot.tree).get('steam')?.title).toBe('Steam')
  })
  it('keeps an unusual URL scheme in the tree on edit', async () => {
    const { coordinator, bookmarks } = fixture()
    const update = vi.spyOn(bookmarks, 'update')
    await coordinator.execute({
      type: 'node.update',
      id: 'steam',
      title: 'Steam',
      url: 'data:text/plain,hello',
    })
    expect(update).toHaveBeenCalledWith('steam', expect.objectContaining({ url: 'data:text/plain,hello' }))
  })
  it('observes external bookmark manager changes without writing them back', async () => {
    const { bookmarks, coordinator } = fixture()
    await coordinator.ready
    await bookmarks.update('steam', { title: 'Externally edited' })
    expect(indexTree((await coordinator.snapshot()).tree).get('steam')?.title).toBe('Externally edited')
  })
  it('moves a bookmark between real folders', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({ type: 'node.move', id: 'steam', parentId: 'work' })
    expect(indexTree(result.snapshot.tree).get('steam')?.parentId).toBe('work')
    expect(projectGroups(result.snapshot).find(group => group.id === 'work')?.tiles.steam.size).toBe('large')
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(indexTree(undo.snapshot.tree).get('steam')?.parentId).toBe('bar')
  })
  it('does not reorder native bookmarks when the visual layout changes', async () => {
    const { coordinator, bookmarks } = fixture()
    const before = indexTree(await bookmarks.getTree()).get('bar')!.children!.map(node => node.id)
    const layout = projectGroups(await coordinator.snapshot())[0].layout.map(entry => ({ ...entry, x: entry.x + 5 }))
    await coordinator.execute({
      type: 'layout.commit',
      layouts: { bar: layout },
    })
    expect(indexTree(await bookmarks.getTree()).get('bar')!.children!.map(node => node.id)).toEqual(before)
  })
  it('combines cross-grid callbacks into one native move', async () => {
    const { coordinator, bookmarks } = fixture()
    const move = vi.spyOn(bookmarks, 'move')
    const groups = projectGroups(await coordinator.snapshot())
    const source = groups[0]
    const destination = groups[1]
    const moving = source.layout.find(entry => entry.i === 'steam')!
    const result = await coordinator.execute({
      type: 'layout.commit',
      layouts: {
        bar: source.layout.filter(entry => entry.i !== 'steam'),
        work: [
          ...destination.layout,
          { ...moving, x: 4, y: 0 },
        ],
      },
    })
    expect(move).toHaveBeenCalledTimes(1)
    expect(indexTree(result.snapshot.tree).get('steam')?.parentId).toBe('work')
  })
  it('keeps empty source folders after moving their last bookmark', async () => {
    const { coordinator } = fixture()
    await coordinator.execute({ type: 'node.move', id: 'storybook', parentId: 'bar' })
    const result = await coordinator.execute({ type: 'node.move', id: 'snapgrid', parentId: 'bar' })
    expect(projectGroups(result.snapshot).find(group => group.id === 'tools')?.layout).toEqual([])
  })
  it('protects browser containers from destructive operations', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({ type: 'node.remove', id: 'bar' })).rejects.toThrow('read-only')
    await expect(coordinator.execute({ type: 'node.update', id: 'bar', title: 'Mine' })).rejects.toThrow('read-only')
    await expect(coordinator.execute({ type: 'folder.create', parentId: 'root', title: 'Forbidden' })).rejects.toThrow('protected technical root')
  })
  it('rejects moving a folder into its descendants', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({ type: 'node.move', id: 'learning', parentId: 'tools' })).rejects.toThrow('descendant')
  })
  it('resizes tiles and persists metadata without modifying the bookmark', async () => {
    const { coordinator, bookmarks } = fixture()
    const update = vi.spyOn(bookmarks, 'update')
    const result = await coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { size: 'small', colorIndex: 3, color: '#123456' },
    })
    expect(result.snapshot.appearance.steam).toEqual({ size: 'small', colorIndex: 3, color: '#123456' })
    expect(update).not.toHaveBeenCalled()
  })
  it('neither writes nor publishes for a no-op update', async () => {
    const { coordinator, storage } = fixture()
    const write = vi.spyOn(storage, 'write')
    const listener = vi.fn()
    coordinator.subscribe(listener)
    const result = await coordinator.execute({
      type: 'node.update',
      id: 'steam',
      title: 'Steam',
      url: 'https://store.steampowered.com/',
    })
    expect(result.changed).toBe(false)
    expect(write).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
  })
  it('writes and publishes exactly once for a changed update', async () => {
    const { coordinator, storage } = fixture()
    const write = vi.spyOn(storage, 'write')
    const listener = vi.fn()
    coordinator.subscribe(listener)
    const result = await coordinator.execute({
      type: 'node.update',
      id: 'steam',
      title: 'Design files',
      url: 'https://store.steampowered.com/files',
    })
    expect(result.changed).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][0]).toBe(result.snapshot)
    expect(write).toHaveBeenCalledTimes(1)
  })
  it('keeps the history on a settings update without touching the tree', async () => {
    const { coordinator, bookmarks } = fixture()
    const updated = await coordinator.execute({
      type: 'node.update',
      id: 'steam',
      title: 'Design files',
      url: 'https://store.steampowered.com/files',
    })
    const getTree = vi.spyOn(bookmarks, 'getTree')
    const result = await coordinator.execute({
      type: 'settings.update',
      patch: { density: 'compact' },
    })
    expect(result.changed).toBe(true)
    expect(result.snapshot.undos.map(entry => entry.id)).toEqual([updated.notice!.undoId])
    expect(getTree).not.toHaveBeenCalled()
  })
})

describe('bookmark creation', () => {
  it('stores the suggested swatch index without a custom color', async () => {
    const { coordinator, storage } = fixture()
    const result = await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      colorIndex: 5,
    })
    const created = flatten(result.snapshot.tree).find(node => node.url === 'https://example.com')!
    expect(result.snapshot.appearance[created.id]).toEqual({ colorIndex: 5 })
    expect(result.snapshot.appearance[created.id]?.color).toBeUndefined()
    expect(storage.data?.appearance[created.id]).toEqual({ colorIndex: 5 })
  })
  it('keeps the hashed accent when no swatch is available', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
    })
    const created = flatten(result.snapshot.tree).find(node => node.url === 'https://example.com')!
    expect(result.snapshot.appearance[created.id]).toBeUndefined()
  })
  it('rejects an invalid color index before creating the bookmark', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    await expect(coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      colorIndex: 8,
    })).rejects.toThrow('Color index')
    expect(create).not.toHaveBeenCalled()
  })
  it('stores a custom color without a swatch index', async () => {
    const { coordinator, storage } = fixture()
    const result = await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      color: '#abcdef',
    })
    const created = flatten(result.snapshot.tree).find(node => node.url === 'https://example.com')!
    expect(result.snapshot.appearance[created.id]).toEqual({ color: '#abcdef' })
    expect(storage.data?.appearance[created.id]).toEqual({ color: '#abcdef' })
  })
  it('rejects an invalid custom color before creating the bookmark', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    await expect(coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      color: 'red',
    })).rejects.toThrow('hex color')
    expect(create).not.toHaveBeenCalled()
  })
  it('keeps an unusual URL scheme in the tree on create', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    const result = await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Odd address',
      url: 'javascript:alert(1)',
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ url: 'javascript:alert(1)' }))
    expect(flatten(result.snapshot.tree).some(node => node.url === 'javascript:alert(1)')).toBe(true)
  })
  it('trims the URL before creating the bookmark', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Spaced address',
      url: '  https://example.com  ',
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://example.com' }))
  })
})

describe('folder creation', () => {
  it('stores a chosen swatch index on the new folder', async () => {
    const { coordinator, storage } = fixture()
    const result = await coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: 'Example folder',
      colorIndex: 3,
    })
    const created = flatten(result.snapshot.tree).find(node => node.title === 'Example folder')!
    expect(result.snapshot.appearance[created.id]).toEqual({ colorIndex: 3 })
    expect(storage.data?.appearance[created.id]).toEqual({ colorIndex: 3 })
  })
  it('stores a custom color on the new folder', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: 'Example folder',
      color: '#123456',
    })
    const created = flatten(result.snapshot.tree).find(node => node.title === 'Example folder')!
    expect(result.snapshot.appearance[created.id]).toEqual({ color: '#123456' })
  })
  it('keeps the hashed accent when no color is chosen', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: 'Example folder',
    })
    const created = flatten(result.snapshot.tree).find(node => node.title === 'Example folder')!
    expect(result.snapshot.appearance[created.id]).toBeUndefined()
  })
  it('creates a folder with an empty name', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    await coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: '   ',
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ parentId: 'bar', title: '' }))
  })
  it('renames a folder to an empty name', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({ type: 'node.update', id: 'work', title: '' })
    expect(indexTree(result.snapshot.tree).get('work')?.title).toBe('')
  })
  it('still requires a bookmark name', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({
      type: 'node.update',
      id: 'steam',
      title: '   ',
    })).rejects.toThrow('Give this bookmark or folder a name')
  })
  it('rejects an invalid color before creating the folder', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    await expect(coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: 'Example folder',
      color: '#abcd',
    })).rejects.toThrow('hex color')
    expect(create).not.toHaveBeenCalled()
  })
})

describe('durable Undo', () => {
  it('immediately deletes and restores a bookmark under a new ID with its appearance', async () => {
    const { coordinator } = fixture()
    await coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { colorIndex: 3, color: '#123456' },
    })
    const deleted = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    expect(indexTree(deleted.snapshot.tree).has('steam')).toBe(false)
    expect(deleted.snapshot.undos.at(-1)?.id).toBe(deleted.notice!.undoId)
    const restored = await coordinator.execute({ type: 'undo', id: deleted.notice!.undoId! })
    const newNode = flatten(restored.snapshot.tree).find(node => node.title === 'Steam')!
    expect(newNode.id).not.toBe('steam')
    expect(restored.snapshot.appearance[newNode.id]?.color).toBe('#123456')
    expect(restored.snapshot.layouts.bar.some(entry => entry.i === newNode.id)).toBe(true)
  })
  it('redoes a delete and undoes it again', async () => {
    const { coordinator } = fixture()
    const deleted = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    const undone = await coordinator.execute({ type: 'undo', id: deleted.notice!.undoId! })
    expect(flatten(undone.snapshot.tree).some(node => node.title === 'Steam')).toBe(true)
    expect(undone.snapshot.redos.map(entry => entry.id)).toEqual([deleted.notice!.undoId])
    const redone = await coordinator.execute({ type: 'redo', id: deleted.notice!.undoId! })
    expect(flatten(redone.snapshot.tree).some(node => node.title === 'Steam')).toBe(false)
    const again = await coordinator.execute({ type: 'undo', id: deleted.notice!.undoId! })
    expect(flatten(again.snapshot.tree).some(node => node.title === 'Steam')).toBe(true)
  })
  it('undoes and redoes a bookmark creation', async () => {
    const { coordinator } = fixture()
    const created = await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'New favorite',
      url: 'https://example.com',
    })
    const undone = await coordinator.execute({ type: 'undo', id: created.notice!.undoId! })
    expect(flatten(undone.snapshot.tree).some(node => node.title === 'New favorite')).toBe(false)
    const redone = await coordinator.execute({ type: 'redo', id: created.notice!.undoId! })
    expect(flatten(redone.snapshot.tree).some(node => node.title === 'New favorite')).toBe(true)
  })
  it('caps the history at twenty entries', async () => {
    const { coordinator } = fixture()
    for (let index = 0; index < 22; index++)
      await coordinator.execute({ type: 'node.update', id: 'steam', title: `Title ${index}` })
    const snapshot = await coordinator.snapshot()
    expect(snapshot.undos).toHaveLength(20)
  })
  it('drops legacy undo records when the presentation data upgrades', async () => {
    const bookmarks = new MemoryBookmarks(demoTree())
    const storage = new MemoryPersistence(demoData())
    Object.assign(storage.data!, {
      schema: 1,
      undos: [
        { id: 'old-record' },
      ],
    })
    const coordinator = new BookmarkCoordinator(bookmarks, storage, SETTINGS_DEFAULTS, 'preview')
    coordinators.push(coordinator)
    const snapshot = await coordinator.snapshot()
    expect(snapshot.undos).toEqual([])
    expect(snapshot.redos).toEqual([])
  })
  it('undoes two deletes without a false conflict', async () => {
    const { coordinator } = fixture()
    const before = await coordinator.snapshot()
    const first = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    const second = await coordinator.execute({ type: 'node.remove', id: 'notion' })
    const undoSecond = await coordinator.execute({ type: 'undo', id: second.notice!.undoId! })
    const undoFirst = await coordinator.execute({ type: 'undo', id: first.notice!.undoId! })
    expect(undoSecond.notice?.tone).not.toBe('info')
    expect(undoFirst.notice?.tone).not.toBe('info')
    const snapshot = await coordinator.snapshot()
    const titles = flatten(snapshot.tree).map(node => node.title)
    expect(titles).toContain('Steam')
    expect(titles).toContain('Notion')
    expect(snapshot.layouts.bar).toHaveLength(before.layouts.bar.length)
    for (const item of snapshot.layouts.bar)
      expect(indexTree(snapshot.tree).has(item.i)).toBe(true)
  })
  it('keeps the redo branch until a new action', async () => {
    const { coordinator } = fixture()
    const first = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    await coordinator.execute({ type: 'undo', id: first.notice!.undoId! })
    expect((await coordinator.snapshot()).redos).toHaveLength(1)
    await coordinator.execute({ type: 'node.remove', id: 'linear' })
    expect((await coordinator.snapshot()).redos).toEqual([])
  })
  it('persists the history across a coordinator restart', async () => {
    const { coordinator, bookmarks, storage } = fixture()
    const deleted = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    coordinator.dispose()
    const next = new BookmarkCoordinator(bookmarks, storage, SETTINGS_DEFAULTS, 'preview')
    coordinators.push(next)
    const snapshot = await next.snapshot()
    expect(snapshot.undos.map(entry => entry.id)).toEqual([deleted.notice!.undoId])
    await next.execute({ type: 'undo', id: deleted.notice!.undoId! })
    expect(flatten((await next.snapshot()).tree).some(node => node.title === 'Steam')).toBe(true)
  })
  it('skips an undo when the item moved elsewhere', async () => {
    const { coordinator, bookmarks } = fixture()
    const moved = await coordinator.execute({ type: 'node.move', id: 'steam', parentId: 'work' })
    await bookmarks.move('steam', { parentId: 'other' })
    const undone = await coordinator.execute({ type: 'undo', id: moved.notice!.undoId! })
    expect(undone.notice?.tone).toBe('info')
    expect(indexTree(await bookmarks.getTree()).get('steam')?.parentId).toBe('other')
  })
  it('restores an entire folder hierarchy, ordering, and ID-remapped layouts', async () => {
    const { coordinator } = fixture()
    const deleted = await coordinator.execute({ type: 'node.remove', id: 'learning' })
    expect(indexTree(deleted.snapshot.tree).has('tools')).toBe(false)
    const restored = await coordinator.execute({ type: 'undo', id: deleted.notice!.undoId! })
    const learning = flatten(restored.snapshot.tree).find(node => node.title === 'Learning')!
    expect(learning.children?.map(node => node.title)).toEqual([
      'MDN Web Docs',
      'Svelte',
      'TypeScript',
      'Tailwind CSS',
      'Tools',
    ])
    expect(flatten([learning]).filter(isBookmark)).toHaveLength(6)
    expect(restored.snapshot.layouts[learning.id]).toHaveLength(4)
    for (const entry of restored.snapshot.layouts[learning.id]) expect(indexTree(restored.snapshot.tree).has(entry.i)).toBe(true)
  })
  it('keeps a deletion undoable even if the history cannot be persisted', async () => {
    const { coordinator, storage } = fixture()
    await coordinator.ready
    vi.spyOn(storage, 'writeHistory').mockRejectedValue(new Error('Storage quota exceeded'))
    const removed = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    expect(removed.changed).toBe(true)
    expect(removed.notice?.undoId).toBeDefined()
  })
  it('finishes an interrupted undo after a background restart', async () => {
    const { coordinator, bookmarks, storage } = fixture()
    const result = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    coordinator.dispose()
    storage.history!.entries[0].pending = 'undo'
    const next = new BookmarkCoordinator(bookmarks, storage, SETTINGS_DEFAULTS, 'preview')
    coordinators.push(next)
    const snapshot = await next.snapshot()
    expect(snapshot.undos).toEqual([])
    expect(flatten(snapshot.tree).some(node => node.title === 'Steam')).toBe(true)
    expect(result.notice!.undoId).toBe(storage.history!.entries[0].id)
  })
  it('skips newer external edits and reports a partial undo', async () => {
    const { coordinator, bookmarks } = fixture()
    const edited = await coordinator.execute({ type: 'node.update', id: 'steam', title: 'First change' })
    await bookmarks.update('steam', { title: 'Newer external change' })
    const undone = await coordinator.execute({ type: 'undo', id: edited.notice!.undoId! })
    expect(undone.notice?.tone).toBe('info')
    expect(indexTree(await bookmarks.getTree()).get('steam')?.title).toBe('Newer external change')
  })
  it('restores into the nearest surviving ancestor if the original parent was deleted', async () => {
    const { coordinator, bookmarks } = fixture()
    const deleted = await coordinator.execute({ type: 'node.remove', id: 'slack' })
    await bookmarks.remove('work', true)
    const restored = await coordinator.execute({ type: 'undo', id: deleted.notice!.undoId! })
    expect(flatten(restored.snapshot.tree).find(node => node.title === 'Slack')?.parentId).toBe('bar')
  })
  it('keeps the history without a time limit', async () => {
    const { coordinator } = fixture()
    const deleted = await coordinator.execute({ type: 'node.remove', id: 'steam' })
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 86_400_000)
    try {
      const restored = await coordinator.execute({ type: 'undo', id: deleted.notice!.undoId! })
      expect(flatten(restored.snapshot.tree).some(node => node.title === 'Steam')).toBe(true)
    }
    finally {
      now.mockRestore()
    }
  })
  it('undoes reset layouts without resetting appearance', async () => {
    const { coordinator } = fixture()
    const reset = await coordinator.execute({ type: 'layout.reset' })
    expect(reset.snapshot.layouts).toEqual({})
    expect(reset.snapshot.appearance.steam.size).toBe('large')
    const undone = await coordinator.execute({ type: 'undo', id: reset.notice!.undoId! })
    expect(undone.snapshot.layouts.bar).toHaveLength(5)
  })
  it('resets presentation data and Undo history without changing bookmarks', async () => {
    const { coordinator, bookmarks, storage } = fixture()
    await coordinator.execute({
      type: 'settings.update',
      patch: {
        density: 'compact',
        showDomains: false,
        originalFavicons: true,
      },
    })
    await coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { color: '#123456' },
    })
    await coordinator.execute({ type: 'node.update', id: 'linear', title: 'Linear renamed' })
    const bookmarksBefore = await bookmarks.getTree()
    const reset = await coordinator.execute({ type: 'factory.reset' })
    expect(reset.snapshot.appearance).toEqual({})
    expect(reset.snapshot.layouts).toEqual({})
    expect(reset.snapshot.settings).toEqual(SETTINGS_DEFAULTS)
    expect(reset.snapshot.undos).toEqual([])
    expect(reset.notice?.undoId).toBeUndefined()
    expect(storage.data).toMatchObject({
      appearance: {},
      layouts: {},
      settings: SETTINGS_DEFAULTS,
    })
    expect(storage.history?.entries).toEqual([])
    expect(await bookmarks.getTree()).toEqual(bookmarksBefore)
  })
  it('stores the original favicons setting and rejects a non-boolean', async () => {
    const { coordinator } = fixture()
    const updated = await coordinator.execute({
      type: 'settings.update',
      patch: { originalFavicons: true },
    })
    expect(updated.snapshot.settings.originalFavicons).toBe(true)
    const reverted = await coordinator.execute({
      type: 'settings.update',
      patch: { originalFavicons: false },
    })
    expect(reverted.snapshot.settings.originalFavicons).toBe(false)
    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: { originalFavicons: 1 },
    }))).rejects.toThrow('Invalid favicon setting')
  })
  it('stores a custom background color and rejects an invalid color value', async () => {
    const { coordinator } = fixture()
    const updated = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'color', auto: false, color: '#123abc' },
      },
    })
    expect(updated.snapshot.settings.background).toEqual({ type: 'color', auto: false, color: '#123abc' })
    for (const color of ['rgb(18 52 96)', 'hsl(210 65% 45%)']) {
      const picked = await coordinator.execute({
        type: 'settings.update',
        patch: {
          background: { type: 'color', auto: false, color },
        },
      })
      expect(picked.snapshot.settings.background).toEqual({ type: 'color', auto: false, color })
    }
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'color', auto: false, color: 'red' },
      },
    })).rejects.toThrow('hex, rgb, or hsl')
  })
  it('stores a shader background config and rejects invalid shader options', async () => {
    const { coordinator } = fixture()
    const updated = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: {
          type: 'shader',
          shaderId: 'flow',
          speed: 2,
          targetFps: 30,
          opacity: 0.5,
          mouseInteraction: false,
          parallax: true,
          parallaxZoom: 2,
          renderScale: 0.5,
          auto: false,
          color: '#123abc',
        },
      },
    })
    expect(updated.snapshot.settings.background).toMatchObject({
      type: 'shader',
      shaderId: 'flow',
      speed: 2,
      targetFps: 30,
      opacity: 0.5,
      mouseInteraction: false,
      parallax: true,
      parallaxZoom: 2,
      renderScale: 0.5,
      auto: false,
      color: '#123abc',
    })
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', opacity: 2 },
      },
    })).rejects.toThrow('Invalid shader opacity')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', mouseInteraction: 1 },
      },
    }))).rejects.toThrow('Invalid shader mouse setting')
    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', parallax: 1 },
      },
    }))).rejects.toThrow('Invalid parallax setting')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', parallaxZoom: 5 },
      },
    })).rejects.toThrow('Invalid parallax zoom')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', renderScale: 3 },
      },
    })).rejects.toThrow('Invalid shader render scale')
  })
  it('migrates a legacy whole-percentage parallax zoom to a factor on load', async () => {
    const bookmarks = new MemoryBookmarks(demoTree())
    const seeded = {
      ...demoData(),
      settings: {
        ...SETTINGS_DEFAULTS,
        background: { type: 'image' as const, url: '', parallaxZoom: 250 },
      },
    }
    const storage = new MemoryPersistence(seeded)
    const coordinator = new BookmarkCoordinator(bookmarks, storage, SETTINGS_DEFAULTS, 'preview')
    coordinators.push(coordinator)
    await coordinator.ready
    expect((await coordinator.snapshot()).settings.background).toMatchObject({ parallaxZoom: 2.5 })
  })
  it('stores an image background and rejects invalid values', async () => {
    const { coordinator } = fixture()
    const dataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    const updated = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: {
          type: 'image',
          url: dataUri,
          fit: 'contain',
          opacity: 0.5,
          parallax: true,
          auto: false,
          color: '#123abc',
        },
      },
    })
    expect(updated.snapshot.settings.background).toMatchObject({
      type: 'image',
      url: dataUri,
      fit: 'contain',
      opacity: 0.5,
      parallax: true,
      auto: false,
      color: '#123abc',
    })
    const remote = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: 'https://example.com/wallpaper.jpg' },
      },
    })
    expect(remote.snapshot.settings.background).toMatchObject({ type: 'image', url: 'https://example.com/wallpaper.jpg' })
    const idb = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: 'idb:123e4567-e89b-42d3-a456-426655440000' },
      },
    })
    expect(idb.snapshot.settings.background).toMatchObject({ type: 'image', url: 'idb:123e4567-e89b-42d3-a456-426655440000' })
    const zoomed = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', parallaxZoom: 2.5 },
      },
    })
    expect(zoomed.snapshot.settings.background).toMatchObject({ parallaxZoom: 2.5 })

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', parallaxZoom: 175 },
      },
    }))).rejects.toThrow('Invalid parallax zoom')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', parallaxZoom: 0.5 },
      },
    })).rejects.toThrow('Invalid parallax zoom')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: 'idb:not-a-uuid' },
      },
    })).rejects.toThrow('stored image reference')
    const empty = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '' },
      },
    })
    expect(empty.snapshot.settings.background).toMatchObject({ type: 'image', url: '' })
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: 'ftp://example.com/a.png' },
      },
    })).rejects.toThrow('http(s)')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: 'javascript:alert(1)' },
      },
    })).rejects.toThrow('http(s)')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: 'data:text/html;base64,PHN2Zz4=' },
      },
    })).rejects.toThrow('Unsupported image data')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', fit: 'stretch' },
      },
    }))).rejects.toThrow('Invalid image fit')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', fit: 'none' },
      },
    }))).rejects.toThrow('Invalid image fit')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', opacity: 2 },
      },
    })).rejects.toThrow('Invalid image opacity')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', parallax: 1 },
      },
    }))).rejects.toThrow('Invalid parallax setting')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'image', url: '', color: 'red' },
      },
    })).rejects.toThrow('hex, rgb, or hsl')
  })
  it('stores a YouTube background and rejects invalid values', async () => {
    const { coordinator } = fixture()
    const updated = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', fit: 'contain' },
      },
    })
    expect(updated.snapshot.settings.background).toMatchObject({ type: 'youtube', fit: 'contain' })
    const playlist = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: 'https://www.youtube.com/playlist?list=PLabc123XYZ_-0123456789abcdef' },
      },
    })
    expect(playlist.snapshot.settings.background).toMatchObject({ type: 'youtube', url: 'https://www.youtube.com/playlist?list=PLabc123XYZ_-0123456789abcdef' })
    const watchWithList = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123XYZ_-0123456789abcdef' },
      },
    })
    expect(watchWithList.snapshot.settings.background).toMatchObject({ type: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123XYZ_-0123456789abcdef' })
    const ordered = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', playlistOrder: 'sequential' },
      },
    })
    expect(ordered.snapshot.settings.background).toMatchObject({ type: 'youtube', playlistOrder: 'sequential' })

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', playlistOrder: 'spiral' },
      },
    }))).rejects.toThrow('Invalid playlist order')
    const full = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: {
          type: 'youtube',
          url: '',
          fit: 'fill',
          opacity: 0.5,
          parallax: true,
          parallaxZoom: 2,
          playbackRate: 1.5,
          paused: true,
          auto: false,
          color: '#123abc',
        },
      },
    })
    expect(full.snapshot.settings.background).toMatchObject({
      type: 'youtube',
      fit: 'fill',
      opacity: 0.5,
      parallax: true,
      parallaxZoom: 2,
      playbackRate: 1.5,
      paused: true,
      auto: false,
      color: '#123abc',
    })

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', fit: 'stretch' },
      },
    }))).rejects.toThrow('Invalid YouTube fit')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', fit: 'none' },
      },
    }))).rejects.toThrow('Invalid YouTube fit')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', opacity: 2 },
      },
    })).rejects.toThrow('Invalid YouTube opacity')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', playbackRate: 1.75 },
      },
    }))).rejects.toThrow('Invalid YouTube playback rate')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', playbackRate: '2' },
      },
    }))).rejects.toThrow('Invalid YouTube playback rate')

    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', parallax: 1 },
      },
    }))).rejects.toThrow('Invalid parallax setting')
    await expect(coordinator.execute(untrustedCommand({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', paused: 'yes' },
      },
    }))).rejects.toThrow('Invalid background setting')

    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', parallaxZoom: 0.5 },
      },
    })).rejects.toThrow('Invalid parallax zoom')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'youtube', url: '', color: 'red' },
      },
    })).rejects.toThrow('hex, rgb, or hsl')
  })
})

describe('folder tiles', () => {
  it('moves a folder tile between groups and undoes the move', async () => {
    const { coordinator } = fixture()
    const groups = projectGroups(await coordinator.snapshot())
    const source = groups.find(group => group.id === 'bar')!
    const destination = groups.find(group => group.id === 'work')!
    const moving = source.layout.find(entry => entry.i === 'learning')!
    const result = await coordinator.execute({
      type: 'layout.commit',
      layouts: {
        bar: source.layout.filter(entry => entry.i !== 'learning'),
        work: [
          ...destination.layout,
          { ...moving, x: 4, y: 0 },
        ],
      },
    })
    expect(indexTree(result.snapshot.tree).get('learning')?.parentId).toBe('work')
    expect(projectGroups(result.snapshot).find(group => group.id === 'work')?.layout.some(entry => entry.i === 'learning')).toBe(true)
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(indexTree(undo.snapshot.tree).get('learning')?.parentId).toBe('bar')
  })
  it('rejects moving a folder into its own descendant via a tile drop', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({
      type: 'layout.commit',
      layouts: {
        tools: [
          {
            i: 'learning',
            x: 4,
            y: 0,
            w: 2,
            h: 2,
          },
        ],
      },
    })).rejects.toThrow('A folder cannot be moved into itself or a descendant.')
  })
  it('rejects moving a folder tile into a managed destination', async () => {
    const tree = demoTree()
    indexTree(tree).get('work')!.unmodifiable = 'managed'
    const bookmarks = new MemoryBookmarks(tree)
    const coordinator = new BookmarkCoordinator(bookmarks, new MemoryPersistence(demoData()), SETTINGS_DEFAULTS, 'preview')
    coordinators.push(coordinator)
    const groups = projectGroups(await coordinator.snapshot())
    const source = groups.find(group => group.id === 'bar')!
    const destination = groups.find(group => group.id === 'work')!
    const moving = source.layout.find(entry => entry.i === 'learning')!
    await expect(coordinator.execute({
      type: 'layout.commit',
      layouts: {
        bar: source.layout.filter(entry => entry.i !== 'learning'),
        work: [
          ...destination.layout,
          { ...moving, x: 4, y: 0 },
        ],
      },
    })).rejects.toThrow('Choose a writable bookmark folder, not the protected technical root.')
  })
  it('customizes a folder tile color and size like a bookmark tile', async () => {
    const { coordinator } = fixture()
    const updated = await coordinator.execute({
      type: 'tile.appearance',
      id: 'tools',
      patch: { colorIndex: 3, color: '#a1b2c3', size: 'large' },
    })
    expect(updated.snapshot.appearance.tools).toMatchObject({ colorIndex: 3, color: '#a1b2c3', size: 'large' })
    const cleared = await coordinator.execute({
      type: 'tile.appearance',
      id: 'tools',
      patch: { color: '' },
    })
    expect(cleared.snapshot.appearance.tools).toMatchObject({ colorIndex: 3, color: '' })
    await expect(coordinator.execute({
      type: 'tile.appearance',
      id: 'tools',
      patch: { colorIndex: 8 },
    })).rejects.toThrow('Color index must be 0-7.')
    await expect(coordinator.execute({
      type: 'tile.appearance',
      id: 'tools',
      patch: { color: 'nope' },
    })).rejects.toThrow('Use a six-digit hex color.')
  })
  it('keeps folder tiles in the persisted layout through an appearance re-pack', async () => {
    const { coordinator } = fixture()
    await coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { size: 'medium' },
    })
    const snapshot = await coordinator.snapshot()
    expect(snapshot.layouts.bar?.some(entry => entry.i === 'learning')).toBe(true)
  })
  it('keeps the folder tile when the folder moves via the move command', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({ type: 'node.move', id: 'tools', parentId: 'work' })
    const groups = projectGroups(result.snapshot)
    expect(groups.find(group => group.id === 'work')!.layout.some(entry => entry.i === 'tools')).toBe(true)
    expect(groups.find(group => group.id === 'learning')!.layout.some(entry => entry.i === 'tools')).toBe(false)
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(indexTree(undo.snapshot.tree).get('tools')?.parentId).toBe('learning')
  })
})

describe('dock grid view', () => {
  it('switches views without touching the stored classic layout', async () => {
    const { coordinator, storage } = fixture()
    const classic = structuredClone(storage.data!.layouts)
    const dock = await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'dock' },
    })
    expect(dock.snapshot.settings.gridView).toBe('dock')
    const dockGroups = projectGroups(dock.snapshot)
    expect(dockGroups.find(group => group.id === 'bar')!.layout.every(entry => entry.y + entry.h <= 2)).toBe(true)
    expect(dockGroups.find(group => group.id === 'bar')!.layout.find(entry => entry.i === 'steam')).toMatchObject({ h: 2 })
    expect(storage.data!.layouts).toEqual(classic)
    expect(storage.data!.dockLayouts).toEqual({})
    const back = await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'classic' },
    })
    expect(back.snapshot.layouts).toEqual(classic)
  })
  it('rejects the Large size in the dock view and accepts it back in classic', async () => {
    const { coordinator } = fixture()
    await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'dock' },
    })
    await expect(coordinator.execute({
      type: 'tile.appearance',
      id: 'linear',
      patch: { size: 'large' },
    })).rejects.toThrow('Dock')
    await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'classic' },
    })
    const result = await coordinator.execute({
      type: 'tile.appearance',
      id: 'linear',
      patch: { size: 'large' },
    })
    expect(result.snapshot.appearance.linear.size).toBe('large')
  })
  it('persists dock drags to the dock map and leaves classic positions untouched', async () => {
    const { coordinator, storage } = fixture()
    const classic = structuredClone(storage.data!.layouts)
    await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'dock' },
    })
    const dock = await coordinator.snapshot()
    const bar = projectGroups(dock).find(group => group.id === 'bar')!.layout.map(entry => (entry.i === 'steam'
      ? { ...entry, x: 8 }
      : entry))
    await coordinator.execute({
      type: 'layout.commit',
      layouts: { bar },
    })
    expect(storage.data!.dockLayouts.bar.find(entry => entry.i === 'steam')?.x).toBe(8)
    expect(storage.data!.layouts).toEqual(classic)
  })
  it('moves a tile in the dock view and restores it on undo', async () => {
    const { coordinator, storage } = fixture()
    await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'dock' },
    })
    const result = await coordinator.execute({ type: 'node.move', id: 'steam', parentId: 'other' })
    expect(storage.data!.dockLayouts.other.map(entry => entry.i)).toContain('steam')
    expect(storage.data!.layouts.other.map(entry => entry.i)).toContain('steam')
    expect(storage.data!.dockLayouts.bar.map(entry => entry.i)).not.toContain('steam')
    await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    const undone = await coordinator.snapshot()
    expect(flatten(undone.tree).find(node => node.id === 'steam')?.parentId).toBe('bar')
    expect(projectGroups(undone).find(group => group.id === 'bar')?.tiles.steam).toBeDefined()
  })
  it('resets and restores both layout maps together', async () => {
    const { coordinator, storage } = fixture()
    await coordinator.execute({
      type: 'settings.update',
      patch: { gridView: 'dock' },
    })
    const reset = await coordinator.execute({ type: 'layout.reset' })
    expect(storage.data!.layouts).toEqual({})
    expect(storage.data!.dockLayouts).toEqual({})
    await coordinator.execute({ type: 'undo', id: reset.notice!.undoId! })
    expect(storage.data!.layouts.bar).toHaveLength(5)
    expect(storage.data!.dockLayouts).toEqual({})
  })
})

describe('color validation', () => {
  it.each(['', '#abcdef', '#ABCDEF', '#123456'])('accepts tile color %j', async (color) => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { color },
    })
    expect(result.snapshot.appearance.steam.color).toBe(color)
  })

  it.each([
    '#',
    '#fff',
    '#12345',
    '#1234567',
    '#gggggg',
    ' #123456',
    '#123456 ',
    'red',
  ])('rejects tile color %j', async (color) => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { color },
    })).rejects.toThrow('six-digit hex')
  })

  it('rejects a null tile color at runtime', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute(untrustedCommand({
      type: 'tile.appearance',
      id: 'steam',
      patch: { color: null },
    }))).rejects.toThrow('six-digit hex')
  })

  it.each([
    [
      'color',
      { type: 'color' },
    ],
    [
      'image',
      { type: 'image', url: '' },
    ],
    [
      'youtube',
      { type: 'youtube', url: '' },
    ],
    [
      'shader',
      { type: 'shader' },
    ],
  ] as const)('accepts an empty %s background color and rejects a short one', async (_type, background) => {
    const { coordinator } = fixture()
    const updated = await coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { ...background, color: '' },
      },
    })
    expect(updated.snapshot.settings.background).toMatchObject({ color: '' })
    for (const color of ['rgb(18 52 96)', 'hsl(210 65% 45%)', 'rgb(18 52 96 / 0.5)', 'hsl(210 65% 45% / 0.5)']) {
      const picked = await coordinator.execute({
        type: 'settings.update',
        patch: {
          background: { ...background, color },
        },
      })
      expect(picked.snapshot.settings.background).toMatchObject({ color })
    }
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { ...background, color: '#fff' },
      },
    })).rejects.toThrow('hex, rgb, or hsl')
  })

  it('stores colorIndex 0 and an empty custom color on bookmark creation', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      colorIndex: 0,
      color: '',
    })
    const created = flatten(result.snapshot.tree).find(node => node.url === 'https://example.com')!
    expect(result.snapshot.appearance[created.id]).toEqual({ colorIndex: 0, color: '' })
  })

  it('rejects a negative color index and a short color before creating the bookmark', async () => {
    const { coordinator, bookmarks } = fixture()
    const create = vi.spyOn(bookmarks, 'create')
    await expect(coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      colorIndex: -1,
    })).rejects.toThrow('Color index')
    await expect(coordinator.execute({
      type: 'bookmark.create',
      parentId: 'bar',
      title: 'Example',
      url: 'https://example.com',
      color: '#fff',
    })).rejects.toThrow('six-digit hex')
    expect(create).not.toHaveBeenCalled()
  })

  it('stores colorIndex 0 on folder creation and rejects a short color', async () => {
    const { coordinator, bookmarks } = fixture()
    const result = await coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: 'New folder',
      colorIndex: 0,
    })
    const created = flatten(result.snapshot.tree).find(node => node.title === 'New folder')!
    expect(result.snapshot.appearance[created.id]).toEqual({ colorIndex: 0 })
    const create = vi.spyOn(bookmarks, 'create')
    await expect(coordinator.execute({
      type: 'folder.create',
      parentId: 'bar',
      title: 'Bad folder',
      color: '#fff',
    })).rejects.toThrow('six-digit hex')
    expect(create).not.toHaveBeenCalled()
  })

  it('stores colorIndex 0 on tile appearance', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'tile.appearance',
      id: 'steam',
      patch: { colorIndex: 0 },
    })
    expect(result.snapshot.appearance.steam.colorIndex).toBe(0)
  })
})

describe('settings validation boundaries', () => {
  it.each([
    [
      'image',
      { type: 'image', url: '' },
      'Invalid image opacity.',
    ],
    [
      'youtube',
      { type: 'youtube', url: '' },
      'Invalid YouTube opacity.',
    ],
    [
      'shader',
      { type: 'shader' },
      'Invalid shader opacity.',
    ],
  ] as const)('accepts %s opacity 0 and 1 and rejects outside the unit interval', async (_type, background, message) => {
    const { coordinator } = fixture()
    for (const opacity of [0, 1]) {
      const updated = await coordinator.execute({
        type: 'settings.update',
        patch: {
          background: { ...background, opacity },
        },
      })
      expect(updated.snapshot.settings.background).toMatchObject({ opacity })
    }
    for (const opacity of [-0.1, 1.1, Number.NaN]) {
      await expect(coordinator.execute({
        type: 'settings.update',
        patch: {
          background: { ...background, opacity },
        },
      })).rejects.toThrow(message)
    }
  })

  it.each([
    [
      'image',
      { type: 'image', url: '' },
    ],
    [
      'youtube',
      { type: 'youtube', url: '' },
    ],
    [
      'shader',
      { type: 'shader' },
    ],
  ] as const)('accepts %s parallaxZoom 1 and 4 and rejects 0.9 and 4.1', async (_type, background) => {
    const { coordinator } = fixture()
    for (const parallaxZoom of [1, 4]) {
      const updated = await coordinator.execute({
        type: 'settings.update',
        patch: {
          background: { ...background, parallaxZoom },
        },
      })
      expect(updated.snapshot.settings.background).toMatchObject({ parallaxZoom })
    }
    for (const parallaxZoom of [0.9, 4.1]) {
      await expect(coordinator.execute({
        type: 'settings.update',
        patch: {
          background: { ...background, parallaxZoom },
        },
      })).rejects.toThrow('Invalid parallax zoom setting.')
    }
  })

  it('rejects a negative shader speed, a non-finite frame rate, and out-of-range render scale', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', speed: -1 },
      },
    })).rejects.toThrow('Invalid shader speed.')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', targetFps: Number.POSITIVE_INFINITY },
      },
    })).rejects.toThrow('Invalid shader frame rate.')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', renderScale: 0.24 },
      },
    })).rejects.toThrow('Invalid shader render scale.')
    await expect(coordinator.execute({
      type: 'settings.update',
      patch: {
        background: { type: 'shader', renderScale: 1.51 },
      },
    })).rejects.toThrow('Invalid shader render scale.')
  })
})

describe('groups and ordering', () => {
  it('marks a folder as a group and undoes it', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({ type: 'group.set', id: 'learning', marked: true })
    expect(result.snapshot.groups.learning).toBe(true)
    expect(projectGroups(result.snapshot).find(group => group.id === 'bar')?.tiles.learning).toBeUndefined()
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(undo.snapshot.groups.learning).toBeUndefined()
    expect(projectGroups(undo.snapshot).find(group => group.id === 'bar')?.tiles.learning).toBeDefined()
  })

  it('rejects a group mark on a browser container', async () => {
    const { coordinator } = fixture()
    await expect(coordinator.execute({ type: 'group.set', id: 'bar', marked: true })).rejects.toThrow()
  })

  it('renames a group to an empty title and undoes it', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({ type: 'group.rename', id: 'work', title: '   ' })
    expect(indexTree(result.snapshot.tree).get('work')?.title).toBe('')
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(indexTree(undo.snapshot.tree).get('work')?.title).toBe('Work')
  })

  it('extracts a tile into a new group with one undo', async () => {
    const { coordinator } = fixture()
    const result = await coordinator.execute({
      type: 'group.extract',
      tileId: 'steam',
      parentId: 'bar',
      index: 0,
    })
    const created = projectGroups(result.snapshot)
      .find(group => group.marked && group.tiles.steam !== undefined)
    expect(created).toBeDefined()
    expect(indexTree(result.snapshot.tree).get('steam')?.parentId).toBe(created!.id)
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(undo.snapshot.groups[created!.id]).toBeUndefined()
    const bar = projectGroups(undo.snapshot).find(group => group.id === 'bar')!
    expect(Object.values(bar.tiles).some(tile => tile.kind === 'bookmark' && tile.title === 'Steam')).toBe(true)
  })

  it('reorders siblings and undoes the order', async () => {
    const { coordinator } = fixture()
    const before = indexTree((await coordinator.snapshot()).tree).get('bar')!.children!.map(node => node.id)
    const result = await coordinator.execute({
      type: 'node.move',
      id: before[0],
      parentId: 'bar',
      index: 3,
    })
    const after = indexTree(result.snapshot.tree).get('bar')!.children!.map(node => node.id)
    expect(after[2]).toBe(before[0])
    const undo = await coordinator.execute({ type: 'undo', id: result.notice!.undoId! })
    expect(indexTree(undo.snapshot.tree).get('bar')!.children!.map(node => node.id)).toEqual(before)
  })
})

describe('nested group marks', () => {
  it('rejects marking a folder inside a group and allows clearing the mark', async () => {
    const { coordinator } = fixture()
    await coordinator.execute({ type: 'group.set', id: 'tools', marked: true })
    await coordinator.execute({ type: 'group.set', id: 'learning', marked: true })
    await expect(coordinator.execute({ type: 'group.set', id: 'tools', marked: true }))
      .rejects
      .toThrow()
    const cleared = await coordinator.execute({ type: 'group.set', id: 'tools', marked: false })
    expect(cleared.snapshot.groups.tools).toBeUndefined()
    const undo = await coordinator.execute({ type: 'undo', id: cleared.notice!.undoId! })
    expect(undo.snapshot.groups.tools).toBe(true)
  })
})
