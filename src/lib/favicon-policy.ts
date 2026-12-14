export const CACHE_VERSION = 1

export const MAX_ENTRIES = 500

const RECHECK_MS = 24 * 60 * 60 * 1000

export interface GlyphRecord {
  key: string
  dataUrl: string
  created: number
  fingerprint: number
  lastChecked: number
}

export function glyphCacheKey(pageUrl: string, tintArgb: number): string {
  return `favicon:${CACHE_VERSION}:${(tintArgb >>> 0).toString(16)}:${pageUrl}`
}

export function fingerprintBytes(bytes: Uint8Array | Uint8ClampedArray): number {
  let h1 = 0xDEADBEEF
  let h2 = 0x41C6CE57
  for (let index = 0; index < bytes.length; index++) {
    const byte = bytes[index]
    h1 = Math.imul(h1 ^ byte, 2654435761)
    h2 = Math.imul(h2 ^ byte, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

export function needsRecheck(lastChecked: number, now: number, recheckMs = RECHECK_MS): boolean {
  return !(Number.isFinite(lastChecked) && lastChecked > 0) || now - lastChecked >= recheckMs
}

export function evictOldest(records: ReadonlyArray<Pick<GlyphRecord, 'key' | 'created'>>, cap = MAX_ENTRIES): string[] {
  if (records.length <= cap)
    return []
  const sorted = [...records].sort((a, b) => a.created - b.created)
  return sorted.slice(0, records.length - cap).map(record => record.key)
}
