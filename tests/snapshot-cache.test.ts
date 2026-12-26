import type { Snapshot } from '$lib/types'
import { SETTINGS_DEFAULTS } from '$lib/config'
import { loadCachedSnapshot, saveCachedSnapshot } from '$lib/snapshot-cache'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const STORAGE_KEY = 'metromark.snapshot-cache.v1'

class FakeStorage implements Storage {
  private values = new Map<string, string>()

  get length() {
    return this.values.size
  }

  clear() {
    this.values.clear()
  }

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  key(index: number) {
    return [
      ...this.values.keys(),
    ][index] ?? null
  }

  removeItem(key: string) {
    this.values.delete(key)
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

function snapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    tree: [],
    appearance: {},
    layouts: {},
    groups: {},
    settings: structuredClone(SETTINGS_DEFAULTS),
    undos: [
      { id: 'undo-1', label: 'Remove Steam' },
    ],
    redos: [
      { id: 'redo-1', label: 'Restore Steam' },
    ],
    revision: 7,
    mode: 'extension',
    ...overrides,
  }
}

describe('snapshot cache', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new FakeStorage())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('round-trips a snapshot without history summaries', () => {
    saveCachedSnapshot(snapshot())

    const loaded = loadCachedSnapshot('extension')

    expect(loaded?.revision).toBe(7)
    expect(loaded?.undos).toEqual([])
    expect(loaded?.redos).toEqual([])
  })

  it('does not seed across modes', () => {
    saveCachedSnapshot(snapshot())

    expect(loadCachedSnapshot('preview')).toBeUndefined()
  })

  it('ignores corrupt JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')

    expect(loadCachedSnapshot('extension')).toBeUndefined()
  })

  it('ignores an unknown cache version', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 99,
        snapshot: snapshot({ undos: [], redos: [] }),
      }),
    )

    expect(loadCachedSnapshot('extension')).toBeUndefined()
  })

  it('ignores a malformed snapshot shape', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        snapshot: { mode: 'extension', tree: 'nope' },
      }),
    )

    expect(loadCachedSnapshot('extension')).toBeUndefined()
  })

  it('skips snapshots too large to cache', () => {
    saveCachedSnapshot(snapshot({
      tree: [
        {
          id: 'bar',
          title: 'x'.repeat(2 * 1024 * 1024),
          children: [],
        },
      ],
    }))

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(loadCachedSnapshot('extension')).toBeUndefined()
  })

  it('is a no-op without localStorage', () => {
    vi.stubGlobal('localStorage', undefined)

    expect(loadCachedSnapshot('extension')).toBeUndefined()
    expect(() => saveCachedSnapshot(snapshot())).not.toThrow()
  })
})
