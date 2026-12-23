import type { Snapshot } from '$lib/types'
import { normalizeTree } from '$lib/adapters/memory'
import { demoData, demoTree } from '$lib/demo'
import { projectGroups } from '$lib/tree'
import { searchGroups } from '$lib/visible-groups'
import { describe, expect, it } from 'vitest'

function fixture(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    ...demoData(),
    tree: normalizeTree(demoTree()),
    revision: 0,
    mode: 'preview',
    undos: [],
    redos: [],
    ...overrides,
  }
}

function search(query: string, currentId = 'bar', overrides: Partial<Snapshot> = {}) {
  const snapshot = fixture(overrides)
  const groups = projectGroups(snapshot)
  return searchGroups(
    groups,
    snapshot.tree,
    currentId,
    query.toLowerCase(),
    snapshot.appearance,
    snapshot.settings.gridView,
  )
}

describe('scoped search', () => {
  it('returns only matching groups in tree order', () => {
    expect(search('svelte').map(group => group.id)).toEqual(['learning'])
  })

  it('keeps every tile when a group title matches', () => {
    const groups = search('inspiration')
    expect(groups.map(group => group.id)).toEqual(['inspiration'])
    expect(groups[0].layout).toHaveLength(5)
  })

  it('stays inside the current subtree', () => {
    expect(search('steam', 'learning')).toEqual([])
  })

  it('finds deeply nested matches', () => {
    expect(search('storybook').map(group => group.id)).toEqual(['tools'])
  })

  it('returns nothing for an empty query', () => {
    expect(search('')).toEqual([])
  })
})
