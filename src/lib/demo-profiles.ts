import type { DemoNodeSpec, DemoProfileSpec } from '$lib/demo-spec'
import type { AppData, Appearance, BookmarkNode } from '$lib/types'
import { BACKGROUND_DEFAULTS, SETTINGS_DEFAULTS } from '$lib/config'
import { emptyData } from '$lib/coordinator'
import { DEMO_PROFILE_SPECS } from '$lib/demo-spec'

export type DemoProfileId = (typeof DEMO_PROFILE_SPECS)[number]['id']

export interface DemoProfile {
  id: DemoProfileId
  label: string
  mode: 'light' | 'dark'
  theme: DemoProfileSpec['theme']
  tree: () => BookmarkNode[]
  data: () => AppData
}

function link(id: string, title: string, url: string): BookmarkNode {
  return { id, title, url }
}

function folder(id: string, title: string, children: BookmarkNode[], folderType?: string): BookmarkNode {
  return { id, title, children, folderType }
}

function demoTreeFor(spec: DemoProfileSpec): { tree: BookmarkNode[], appearance: Record<string, Appearance>, groups: AppData['groups'] } {
  let nextId = 0
  const appearance: Record<string, Appearance> = {}
  const groups: AppData['groups'] = {}
  const nodeToNode = (node: DemoNodeSpec): BookmarkNode => {
    const id = `n${nextId++}`
    appearance[id] = { size: node.size, colorIndex: node.colorIndex }
    if ('children' in node) {
      if (node.group)
        groups[id] = true
      return folder(id, node.title, node.children.map(nodeToNode))
    }
    return link(id, node.title, node.url)
  }
  const tree = [
    folder('root', '', [
      folder('bar', 'Bookmarks bar', spec.bar.map(nodeToNode), 'bookmarks-bar'),
      folder('other', 'Other bookmarks', spec.other.map(nodeToNode), 'other'),
      folder('mobile', 'Mobile bookmarks', (spec.mobile ?? []).map(nodeToNode), 'mobile'),
    ]),
  ]
  return { tree, appearance, groups }
}

function treeFor(spec: DemoProfileSpec): BookmarkNode[] {
  return demoTreeFor(spec).tree
}

function backgroundFor(background: DemoProfileSpec['background']): DemoProfileSpec['background'] {
  return {
    ...BACKGROUND_DEFAULTS[background.type],
    ...background,
  }
}

function dataFor(spec: DemoProfileSpec): AppData {
  const background = backgroundFor(spec.background)
  const { appearance, groups } = demoTreeFor(spec)
  return {
    ...emptyData({
      ...SETTINGS_DEFAULTS,
      density: 'compact',
      background,
      language: 'en',
    }),
    appearance,
    groups,
  }
}

function defineProfile(spec: DemoProfileSpec & { id: DemoProfileId }): DemoProfile {
  return {
    id: spec.id,
    label: spec.label,
    mode: spec.mode,
    theme: spec.theme,
    tree: () => treeFor(spec),
    data: () => dataFor(spec),
  }
}

const byId = new Map(DEMO_PROFILE_SPECS.map(spec => [
  spec.id,
  defineProfile(spec),
]))

function mustGet(id: DemoProfileId): DemoProfile {
  const profile = byId.get(id)
  if (!profile)
    throw new Error(`Demo profile "${id}" is missing from DEMO_PROFILE_SPECS`)
  return profile
}

export const DEMO_PROFILES: Record<DemoProfileId, DemoProfile> = {
  'daily-work': mustGet('daily-work'),
  'multi-project': mustGet('multi-project'),
  'research': mustGet('research'),
  'travel': mustGet('travel'),
  'cooking': mustGet('cooking'),
  'gamer': mustGet('gamer'),
  'athlete': mustGet('athlete'),
}

export function isDemoProfileId(value: unknown): value is DemoProfileId {
  return typeof value === 'string' && DEMO_PROFILE_SPECS.some(spec => spec.id === value)
}
