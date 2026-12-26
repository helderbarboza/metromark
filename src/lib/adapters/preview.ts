import type { AppData, BookmarkNode, Client, HistoryStore, Settings } from '$lib/types'
import { MemoryBookmarks, MemoryPersistence } from '$lib/adapters/memory'
import { normalizeImageBackgroundSettings } from '$lib/background-image'
import { BookmarkCoordinator } from '$lib/coordinator'
import { demoData, demoTree } from '$lib/demo'
import { inspectLaunchUrl } from '$lib/launch-url'
import { getT } from '$lib/locale'
import {
  PREVIEW_DATA_KEY,
  PREVIEW_HISTORY_KEY,
  PREVIEW_MODE_KEY,
  PREVIEW_PROFILE_KEY,
  PREVIEW_THEME_KEY,
  PREVIEW_THEME_SELECTIONS_KEY,
  PREVIEW_TREE_KEY,
} from '$lib/preview-storage-keys'
import * as v from 'valibot'

function readJson<T>(key: string, fallback: () => T): T {
  try {
    const value = localStorage.getItem(key)
    if (value == null || value === '') {
      return fallback()
    }
    return v.parse(v.custom<T>(() => true), JSON.parse(value))
  }
  catch {
    return fallback()
  }
}
export function createPreviewClient(settings: Settings, persistent = true): Client {
  const bookmarks = new MemoryBookmarks(persistent
    ? readJson<BookmarkNode[]>(PREVIEW_TREE_KEY, demoTree)
    : demoTree(), persistent
    ? tree => localStorage.setItem(PREVIEW_TREE_KEY, JSON.stringify(tree))
    : undefined)
  const memory = new MemoryPersistence(demoData(), {
    schema: 2,
    entries: [],
    cursor: 0,
  })
  const persistence = persistent
    ? {
        async read() { return readJson<AppData>(PREVIEW_DATA_KEY, demoData) },
        async write(data: AppData) { localStorage.setItem(PREVIEW_DATA_KEY, JSON.stringify(data)) },
        async readHistory() { return readJson<HistoryStore | undefined>(PREVIEW_HISTORY_KEY, () => undefined) },
        async writeHistory(history: HistoryStore) { localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(history)) },
      }
    : memory
  let coordinator = new BookmarkCoordinator(bookmarks, persistence, settings, 'preview')
  const clients = new Set<(snapshot: Awaited<ReturnType<typeof coordinator.snapshot>>) => void>()
  const notify = (snapshot: Awaited<ReturnType<typeof coordinator.snapshot>>) => {
    for (const listener of clients) listener(snapshot)
  }
  const clientId = crypto.randomUUID()
  function subscribeCoordinator(): () => void {
    return coordinator.subscribe((snapshot, sourceId) => {
      if (sourceId === clientId)
        return
      notify(snapshot)
    })
  }
  let unsubscribe = subscribeCoordinator()
  function recreateCoordinator(): void {
    coordinator.dispose()
    unsubscribe()
    coordinator = new BookmarkCoordinator(bookmarks, persistence, settings, 'preview')
    unsubscribe = subscribeCoordinator()
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === PREVIEW_TREE_KEY)
      bookmarks.replace(readJson(PREVIEW_TREE_KEY, demoTree))
    if (event.key === PREVIEW_DATA_KEY || event.key === PREVIEW_HISTORY_KEY) {
      recreateCoordinator()
      void coordinator.snapshot().then(notify)
    }
  }
  if (persistent)
    window.addEventListener('storage', onStorage)
  return {
    mode: 'preview',
    async initialSettings() {
      const stored = await persistence.read()
      return normalizeImageBackgroundSettings({
        ...settings,
        ...stored?.settings,
      })
    },
    snapshot: async () => coordinator.snapshot(),
    execute: async command => coordinator.execute(command, clientId),
    subscribe(listener) {
      clients.add(listener)
      return () => {
        clients.delete(listener)
      }
    },
    async open(url, disposition) {
      const target = inspectLaunchUrl(url)
      if (!target.ok)
        throw new Error(getT().urlErrors.unsafeScheme())
      window.open(target.url, '_blank', disposition === 'window'
        ? 'noopener,noreferrer,popup'
        : 'noopener,noreferrer')
    },
    async resetPreview() {
      if (persistent) {
        localStorage.removeItem(PREVIEW_TREE_KEY)
        localStorage.removeItem(PREVIEW_DATA_KEY)
        localStorage.removeItem(PREVIEW_HISTORY_KEY)
        localStorage.removeItem(PREVIEW_MODE_KEY)
        localStorage.removeItem(PREVIEW_THEME_KEY)
        localStorage.removeItem(PREVIEW_THEME_SELECTIONS_KEY)
        localStorage.removeItem(PREVIEW_PROFILE_KEY)
      }
      bookmarks.replace(demoTree())
      if (!persistent)
        memory.data = demoData()
      recreateCoordinator()
      const snapshot = await coordinator.snapshot()
      notify(snapshot)
      return snapshot
    },
    dispose() {
      coordinator.dispose()
      unsubscribe()
      clients.clear()
      window.removeEventListener('storage', onStorage)
    },
  }
}
