import type { Snapshot } from '$lib/types'
import { normalizeTree } from '$lib/adapters/memory'
import { demoData, demoTree } from '$lib/demo'
import {
  boardSequence,
  firstContainer,
  firstContainerOfRoot,
  folderCrumbs,
  groupSequence,
  plainAncestorOf,
  plainChildFolders,
  resolveStartFolder,
  subtreeFolderIds,
} from '$lib/group-sequence'
import { projectGroups } from '$lib/tree'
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

describe('group sequence', () => {
  it('starts with the current folder and follows marked folders depth-first', () => {
    const snapshot = fixture()
    const groups = projectGroups(snapshot)
    const bar = groups.find(group => group.id === 'bar')
    expect(groupSequence(bar, snapshot.tree, groups).map(group => group.id))
      .toEqual(['bar', 'work', 'inspiration'])
  })

  it('does not render a marked folder inside a group', () => {
    const snapshot = fixture({
      groups: { learning: true, tools: true },
    })
    const groups = projectGroups(snapshot)
    const bar = groups.find(group => group.id === 'bar')
    expect(groupSequence(bar, snapshot.tree, groups).map(group => group.id))
      .toEqual(['bar', 'learning'])
  })

  it('does not enter plain folders', () => {
    const snapshot = fixture({
      groups: { tools: true },
    })
    const groups = projectGroups(snapshot)
    const bar = groups.find(group => group.id === 'bar')
    expect(groupSequence(bar, snapshot.tree, groups).map(group => group.id))
      .toEqual(['bar'])
  })

  it('shows nested marked folders when their plain parent is current', () => {
    const snapshot = fixture({
      groups: { tools: true },
    })
    const groups = projectGroups(snapshot)
    const learning = groups.find(group => group.id === 'learning')
    expect(groupSequence(learning, snapshot.tree, groups).map(group => group.id))
      .toEqual(['learning', 'tools'])
  })

  it('drops an empty current group when other groups follow', () => {
    const groups = projectGroups(fixture())
    const empty = groups.find(group => group.id === 'mobile')!
    const filled = groups.find(group => group.id === 'bar')!
    expect(boardSequence([empty, filled]).map(group => group.id)).toEqual(['bar'])
    expect(boardSequence([filled, empty]).map(group => group.id)).toEqual(['bar', 'mobile'])
    expect(boardSequence([empty]).map(group => group.id)).toEqual(['mobile'])
  })

  it('lists every folder in a subtree in tree order', () => {
    const snapshot = fixture()
    expect(subtreeFolderIds('learning', snapshot.tree))
      .toEqual(['learning', 'tools'])
  })
})

describe('breadcrumb helpers', () => {
  it('excludes the container from the folder path', () => {
    expect(folderCrumbs(fixture().tree, 'tools')).toEqual([
      { id: 'learning', title: 'Learning' },
      { id: 'tools', title: 'Tools' },
    ])
    expect(folderCrumbs(fixture().tree, 'bar')).toEqual([])
  })

  it('lists only plain child folders', () => {
    const snapshot = fixture()
    const groups = projectGroups(snapshot)
    expect(plainChildFolders(groups.find(group => group.id === 'bar')))
      .toEqual([
        { id: 'learning', title: 'Learning' },
      ])
    expect(plainChildFolders(undefined)).toEqual([])
  })

  it('skips marked folders when finding an ancestor', () => {
    const snapshot = fixture({
      groups: { learning: true },
    })
    expect(plainAncestorOf(snapshot.tree, snapshot.groups, 'tools')).toBe('bar')
    expect(plainAncestorOf(snapshot.tree, {}, 'tools')).toBe('learning')
    expect(plainAncestorOf(snapshot.tree, {}, 'bar')).toBeUndefined()
  })

  it('resolves a start folder, falling back from marked or missing folders', () => {
    const snapshot = fixture()
    expect(resolveStartFolder(snapshot.tree, snapshot.groups, 'tools')).toBe('tools')
    expect(resolveStartFolder(snapshot.tree, snapshot.groups, 'work')).toBe('bar')
    expect(resolveStartFolder(snapshot.tree, snapshot.groups, 'bar')).toBe('bar')
    expect(resolveStartFolder(snapshot.tree, snapshot.groups, 'missing')).toBe('bar')
    expect(resolveStartFolder(snapshot.tree, snapshot.groups, '')).toBe('bar')
  })

  it('finds the first container', () => {
    expect(firstContainer(fixture().tree)).toBe('bar')
    expect(firstContainerOfRoot(fixture().tree, 'root')).toBe('bar')
    expect(firstContainerOfRoot(fixture().tree, 'missing')).toBe('bar')
  })
})
