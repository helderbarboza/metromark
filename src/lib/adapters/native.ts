import type { AppData, BookmarkPort, Client, Command, CommandResult, HistoryStore, Snapshot } from '$lib/types'
import { normalizeTree } from '$lib/adapters/memory'
import { normalizeImageBackgroundSettings } from '$lib/background-image'
import { SETTINGS_DEFAULTS } from '$lib/config'
import { inspectLaunchUrl } from '$lib/launch-url'
import { getT } from '$lib/locale'
import { browser } from 'wxt/browser'

export const MESSAGE_SCOPE = 'metromark/v1'
const STORAGE_KEY = 'metromark.presentation.v1'
const HISTORY_KEY = 'metromark.history.v1'
export function nativeBookmarks(): BookmarkPort {
  return {
    async getTree() { return normalizeTree(await browser.bookmarks.getTree()) },
    async create(details) {
      return browser.bookmarks.create(details)
    },
    async update(id, changes) { return browser.bookmarks.update(id, changes) },
    async move(id, destination) {
      if (destination.index === undefined || import.meta.env.BROWSER !== 'firefox')
        return browser.bookmarks.move(id, destination)
      const [node] = await browser.bookmarks.get(id)
      const currentIndex = node?.parentId === destination.parentId
        ? node.index ?? 0
        : undefined
      const index = currentIndex !== undefined && destination.index > currentIndex
        ? destination.index - 1
        : destination.index
      return browser.bookmarks.move(id, { ...destination, index })
    },
    async remove(id, recursive) {
      if (recursive)
        await browser.bookmarks.removeTree(id)
      else
        await browser.bookmarks.remove(id)
    },
    onChange(listener) {
      const events = [
        browser.bookmarks.onCreated,
        browser.bookmarks.onChanged,
        browser.bookmarks.onMoved,
        browser.bookmarks.onRemoved,
        browser.bookmarks.onChildrenReordered,
        browser.bookmarks.onImportBegan,
        browser.bookmarks.onImportEnded,
      ].filter(Boolean)
      for (const event of events) event.addListener(listener)
      return () => {
        for (const event of events) event.removeListener(listener)
      }
    },
  }
}
function isAppData(value: unknown): value is AppData {
  return typeof value === 'object' && value !== null
}
function isHistoryStore(value: unknown): value is HistoryStore {
  return typeof value === 'object' && value !== null && 'schema' in value && value.schema === 2
}

export function nativePersistence() {
  return {
    async read() {
      const result: unknown = (await browser.storage.local.get(STORAGE_KEY))[STORAGE_KEY]
      if (result === undefined) {
        return undefined
      }
      return isAppData(result)
        ? result
        : undefined
    },
    async write(data: AppData) { await browser.storage.local.set({ [STORAGE_KEY]: data }) },
    async readHistory() {
      const result: unknown = (await browser.storage.local.get(HISTORY_KEY))[HISTORY_KEY]
      return isHistoryStore(result)
        ? result
        : undefined
    },
    async writeHistory(history: HistoryStore) {
      await browser.storage.local.set({ [HISTORY_KEY]: history })
    },
  }
}
type Response = { ok: true, snapshot?: Snapshot, result?: CommandResult } | { ok: false, error: string }
export function createNativeClient(): Client {
  const listeners = new Set<(snapshot: Snapshot) => void>()
  let disposed = false
  const clientId = crypto.randomUUID()
  let lastRevision: number | undefined
  const request = async (kind: 'snapshot' | 'execute', command?: Command): Promise<Response & { ok: true }> => {
    const response: Response | undefined = await browser.runtime.sendMessage({
      scope: MESSAGE_SCOPE,
      kind,
      command,
      source: clientId,
    })
    if (!response)
      throw new Error('The extension background did not respond. Reload this tab to reconnect.')
    if (!response.ok)
      throw new Error(response.error)
    return response
  }
  const snapshot = async () => {
    const response = await request('snapshot')
    if (!response.snapshot)
      throw new Error('The bookmark snapshot is unavailable.')
    return response.snapshot
  }
  let refreshInProgress: Promise<void> | undefined
  let refreshAgain = false
  const refresh = () => {
    if (refreshInProgress) {
      refreshAgain = true
      return
    }
    refreshInProgress = snapshot().then((value) => {
      if (!disposed && value.revision !== lastRevision) {
        lastRevision = value.revision
        for (const listener of listeners) listener(value)
      }
    }).catch((error: unknown) => console.error('Reconnection failed:', error)).finally(() => {
      refreshInProgress = undefined
      if (refreshAgain && !disposed) {
        refreshAgain = false
        refresh()
      }
    })
  }
  const onMessage = (message: { scope?: string, kind?: string, snapshot?: Snapshot, source?: string }) => {
    if (message?.scope !== MESSAGE_SCOPE || message.kind !== 'changed')
      return
    if (message.source === clientId)
      return
    if (message.snapshot) {
      if (disposed || message.snapshot.revision === lastRevision)
        return
      lastRevision = message.snapshot.revision
      for (const listener of listeners) listener(message.snapshot)
      return
    }
    refresh()
  }
  browser.runtime.onMessage.addListener(onMessage)
  const onFocus = () => refresh()
  window.addEventListener('focus', onFocus)
  return {
    mode: 'extension',
    async initialSettings() {
      const stored = await nativePersistence().read()
      return normalizeImageBackgroundSettings({
        ...SETTINGS_DEFAULTS,
        ...stored?.settings,
      })
    },
    snapshot,
    async execute(command) {
      const response = await request('execute', command)
      if (!response.result)
        throw new Error('The bookmark command did not return a result.')
      lastRevision = response.result.snapshot.revision
      return response.result
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async open(url, disposition) {
      const target = inspectLaunchUrl(url)
      if (!target.ok)
        throw new Error(getT().urlErrors.unsafeScheme())
      if (disposition === 'window')
        await browser.windows.create({ url: target.url })
      else await browser.tabs.create({ url: target.url })
    },
    dispose() {
      disposed = true
      listeners.clear()
      browser.runtime.onMessage.removeListener(onMessage)
      window.removeEventListener('focus', onFocus)
    },
  }
}
