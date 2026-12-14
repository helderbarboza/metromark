const KEY = 'metromark.playlist-cursor'

export interface PlaylistCursorStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export interface PlaylistCursorStore {
  read: (playlistId: string) => number | null
  write: (playlistId: string, nextIndex: number) => void
}

function readMap(storage: PlaylistCursorStorage | undefined): Record<string, number> {
  if (!storage)
    return {}
  try {
    const raw = storage.getItem(KEY)
    if (raw === null || raw === '')
      return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null)
      return {}
    const out: Record<string, number> = {}
    for (const [playlistId, index] of Object.entries(parsed)) {
      if (typeof index === 'number' && Number.isInteger(index) && index >= 0)
        out[playlistId] = index
    }
    return out
  }
  catch {
    return {}
  }
}

export function createPlaylistCursorStore(
  storage: PlaylistCursorStorage | undefined
    = typeof globalThis.localStorage === 'undefined'
      ? undefined
      : globalThis.localStorage,
): PlaylistCursorStore {
  return {
    read(playlistId) {
      return readMap(storage)[playlistId] ?? null
    },
    write(playlistId, nextIndex) {
      if (!storage)
        return
      try {
        const map = readMap(storage)
        map[playlistId] = nextIndex
        storage.setItem(KEY, JSON.stringify(map))
      }
      catch {
      }
    },
  }
}
