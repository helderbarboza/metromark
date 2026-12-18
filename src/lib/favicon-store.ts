import type { GlyphRecord } from '$lib/favicon-policy'
import { evictOldest, MAX_ENTRIES } from '$lib/favicon-policy'
import { openKeyValueDb, transactionDone } from '$lib/idb'

const DB_NAME = 'metromark-favicons-v1'
const STORE_NAME = 'glyphs'
const BLOCKED_MESSAGE = 'IndexedDB is blocked by another tab.'

async function openDb(): Promise<IDBDatabase> {
  return openKeyValueDb(DB_NAME, STORE_NAME, BLOCKED_MESSAGE)
}

function isGlyphRecord(value: unknown): value is GlyphRecord {
  if (typeof value !== 'object' || value === null)
    return false
  return 'key' in value
    && typeof value.key === 'string'
    && 'dataUrl' in value
    && typeof value.dataUrl === 'string'
    && 'created' in value
    && Number.isFinite(value.created)
    && 'fingerprint' in value
    && Number.isFinite(value.fingerprint)
    && 'lastChecked' in value
    && Number.isFinite(value.lastChecked)
}

/** Read a stored glyph. Returns undefined for unknown keys, malformed records, or any failure. */
export async function loadCachedGlyph(key: string): Promise<GlyphRecord | undefined> {
  try {
    const db = await openDb()
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const request = tx.objectStore(STORE_NAME).get(key)
      return await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(isGlyphRecord(request.result)
          ? request.result
          : undefined)
        request.onerror = () => reject(request.error ?? new Error('Unable to read the cached icon.'))
      })
    }
    finally {
      db.close()
    }
  }
  catch (error) {
    console.warn('[favicons] Reading the glyph cache failed.', error)
    return undefined
  }
}

/** Store a glyph and evict the oldest entries when the cap is exceeded. Failures are logged and ignored. */
export async function saveCachedGlyph(record: GlyphRecord): Promise<void> {
  try {
    const db = await openDb()
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record)
      await transactionDone(tx, 'Unable to cache the icon.')
    }
    finally {
      db.close()
    }
  }
  catch (error) {
    console.warn('[favicons] Caching the icon failed.', error)
    return
  }
  try {
    await evictIfOverCap()
  }
  catch (error) {
    console.warn('[favicons] Glyph cache eviction failed.', error)
  }
}

async function evictIfOverCap(): Promise<void> {
  const db = await openDb()
  try {
    const records = await new Promise<Pick<GlyphRecord, 'key' | 'created'>[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const request = tx.objectStore(STORE_NAME).getAll()
      request.onsuccess = () => {
        const result: unknown = request.result
        if (!Array.isArray(result))
          return resolve([])
        resolve(result
          .filter(isGlyphRecord)
          .map(record => ({ key: record.key, created: record.created })))
      }
      request.onerror = () => reject(request.error ?? new Error('Unable to list cached icons.'))
    })
    const doomed = evictOldest(records, MAX_ENTRIES)
    if (doomed.length === 0)
      return
    const tx = db.transaction(STORE_NAME, 'readwrite')
    for (const key of doomed)
      tx.objectStore(STORE_NAME).delete(key)
    await transactionDone(tx, 'Unable to evict cached icons.')
  }
  finally {
    db.close()
  }
}
