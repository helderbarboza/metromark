import type { Snapshot } from '$lib/types'

const STORAGE_KEY = 'metromark.snapshot-cache.v1'
const CACHE_VERSION = 1
const MAX_SERIALIZED_LENGTH = 2 * 1024 * 1024

interface SnapshotCacheEnvelope {
  version: number
  snapshot: Snapshot
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined'
      ? null
      : localStorage
  }
  catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSnapshot(value: unknown, mode: Snapshot['mode']): value is Snapshot {
  if (!isRecord(value))
    return false
  return value.mode === mode
    && Array.isArray(value.tree)
    && isRecord(value.appearance)
    && isRecord(value.layouts)
    && isRecord(value.groups)
    && isRecord(value.settings)
    && typeof value.revision === 'number'
}

function isEnvelope(value: unknown, mode: Snapshot['mode']): value is SnapshotCacheEnvelope {
  return isRecord(value)
    && value.version === CACHE_VERSION
    && isSnapshot(value.snapshot, mode)
}

/**
 * Last fresh snapshot, kept so a new tab can paint its board immediately
 * and reconcile when the background answers. Provisional only: the caller
 * must not treat it as fresh for mutations. History summaries are never
 * cached, so Undo is unavailable until fresh data arrives.
 */
export function loadCachedSnapshot(mode: Snapshot['mode']): Snapshot | undefined {
  const store = storage()
  if (!store)
    return undefined
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (raw === null)
      return undefined
    const parsed: unknown = JSON.parse(raw)
    if (!isEnvelope(parsed, mode))
      return undefined
    return { ...parsed.snapshot, undos: [], redos: [] }
  }
  catch {
    return undefined
  }
}

export function saveCachedSnapshot(snapshot: Snapshot): void {
  const store = storage()
  if (!store)
    return
  try {
    const envelope: SnapshotCacheEnvelope = {
      version: CACHE_VERSION,
      snapshot: { ...snapshot, undos: [], redos: [] },
    }
    const serialized = JSON.stringify(envelope)
    if (serialized.length > MAX_SERIALIZED_LENGTH)
      return
    store.setItem(STORAGE_KEY, serialized)
  }
  catch {
  }
}
