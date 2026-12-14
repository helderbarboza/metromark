import type { BookmarkNode, BookmarkPort, Command, CommandResult, GroupView, PersistencePort, Snapshot } from '$lib/types'
import process from 'node:process'
import { MemoryBookmarks, MemoryPersistence } from '$lib/adapters/memory'
import { createNativeClient, MESSAGE_SCOPE, nativeBookmarks, nativePersistence } from '$lib/adapters/native'
import { SETTINGS_DEFAULTS } from '$lib/config'
import { BookmarkCoordinator } from '$lib/coordinator'
import { demoData, demoTree } from '$lib/demo'
import { projectGroups } from '$lib/tree'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { browser } from 'wxt/browser'

/**
 * Deferred performance redesign, Phase 1 measurement harness.
 *
 * Gated: run with `PERF_BASELINE=1 npx vitest run --project unit tests/perf-baseline.test.ts`.
 * Prints one markdown row per command scenario per path. The counts are the
 * baseline for the go / no-go gate in AGENTS.md ("Deferred performance redesign").
 *
 * Native mode runs the real `native.ts` adapters against a fake `wxt/browser`;
 * the background wiring mirrors `src/entrypoints/background.ts` (subscribe ->
 * broadcast `changed` carrying snapshot + source; `snapshot`/`execute`
 * requests -> coordinator).
 * Direct mode runs the coordinator on counting memory ports with the preview
 * adapter's publish behaviour mirrored from `src/lib/adapters/preview.ts`
 * (publish -> notify subscribers with the carried snapshot, originator skipped).
 *
 * `applySnapshot` counts client-side applications: the originator applies
 * `result.snapshot` only when the result changed (as App.runCommand does),
 * and every non-origin subscriber notification applies once more. In the real App each
 * applySnapshot also re-derives `projectGroups`, so coordinator-internal
 * projectGroups (counted here) understates App-side projection work by
 * roughly one per applySnapshot.
 */
const fake = vi.hoisted(() => {
  interface FakeState {
    memory: MemoryBookmarks | undefined
    stored: unknown
    background: ((message: Record<string, unknown>) => Promise<unknown>) | undefined
  }

  const counts = {
    getTree: 0,
    storageSet: 0,
    sendExecute: 0,
    sendSnapshot: 0,
    sendChanged: 0,
    publishes: 0,
    snapshotCalls: 0,
    applySnapshot: 0,
    projectGroups: 0,
    mutations: 0,
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
  }

  function makeEvent() {
    const listeners = new Set<(message?: unknown) => void>()
    return {
      listeners,
      addListener(listener: (message?: unknown) => void) {
        listeners.add(listener)
      },
      removeListener(listener: (message?: unknown) => void) {
        listeners.delete(listener)
      },
      fire(message?: unknown) {
        for (const listener of [...listeners])
          listener(message)
      },
    }
  }

  const state: FakeState = {
    memory: undefined,
    stored: undefined,
    background: undefined,
  }

  function requireMemory(): MemoryBookmarks {
    if (!state.memory)
      throw new Error('fake browser used before a memory tree was installed')
    return state.memory
  }

  const bookmarkEvents = [
    makeEvent(),
    makeEvent(),
    makeEvent(),
    makeEvent(),
    makeEvent(),
    makeEvent(),
    makeEvent(),
  ]
  const runtimeMessageEvent = makeEvent()

  const fakeBrowser = {
    runtime: {
      id: 'perf-baseline-extension',
      onMessage: runtimeMessageEvent,
      sendMessage: async (message: unknown) => {
        if (!isRecord(message))
          return undefined
        if (message.kind === 'changed') {
          counts.sendChanged++
          runtimeMessageEvent.fire(message)
          return undefined
        }
        if (message.kind === 'snapshot')
          counts.sendSnapshot++
        if (message.kind === 'execute')
          counts.sendExecute++
        return state.background?.(message)
      },
    },
    bookmarks: {
      getTree: async () => {
        counts.getTree++
        return requireMemory().getTree()
      },
      create: async (details: Parameters<MemoryBookmarks['create']>[0]) => {
        counts.mutations++
        return requireMemory().create(details)
      },
      update: async (id: string, changes: Parameters<MemoryBookmarks['update']>[1]) => {
        counts.mutations++
        return requireMemory().update(id, changes)
      },
      move: async (id: string, destination: Parameters<MemoryBookmarks['move']>[1]) => {
        counts.mutations++
        return requireMemory().move(id, destination)
      },
      remove: async (id: string, recursive: boolean) => {
        counts.mutations++
        return requireMemory().remove(id, recursive)
      },
      removeTree: async (id: string) => {
        counts.mutations++
        return requireMemory().remove(id, true)
      },
      onCreated: bookmarkEvents[0],
      onChanged: bookmarkEvents[1],
      onMoved: bookmarkEvents[2],
      onRemoved: bookmarkEvents[3],
      onChildrenReordered: bookmarkEvents[4],
      onImportBegan: bookmarkEvents[5],
      onImportEnded: bookmarkEvents[6],
    },
    storage: {
      local: {
        get: async (key: string) => {
          return { [key]: state.stored }
        },
        set: async (value: Record<string, unknown>) => {
          counts.storageSet++
          for (const entry of Object.values(value))
            state.stored = structuredClone(entry)
        },
      },
    },
    windows: {
      create: async () => ({}),
    },
    tabs: {
      create: async () => ({}),
    },
  }

  return {
    counts,
    state,
    browser: fakeBrowser,
    bookmarkEvents,
  }
})

vi.mock('wxt/browser', () => ({ browser: fake.browser }))

vi.mock('$lib/tree', async (importOriginal) => {
  const actual = await importOriginal<typeof import('$lib/tree')>()
  return {
    ...actual,
    projectGroups: (snapshot: Parameters<typeof actual.projectGroups>[0]) => {
      fake.counts.projectGroups++
      return actual.projectGroups(snapshot)
    },
  }
})

type Counts = typeof fake.counts

interface Harness {
  execute: (command: Command) => Promise<CommandResult>
  snapshotOnce: () => Promise<Snapshot>
  externalUpdate: () => Promise<void>
  resetCounts: () => void
  initial: Snapshot
  groups: GroupView[]
  dispose: () => void
}

function emptyCounts(): Counts {
  return {
    getTree: 0,
    storageSet: 0,
    sendExecute: 0,
    sendSnapshot: 0,
    sendChanged: 0,
    publishes: 0,
    snapshotCalls: 0,
    applySnapshot: 0,
    projectGroups: 0,
    mutations: 0,
  }
}

function resetCounts(): void {
  Object.assign(fake.counts, emptyCounts())
}

const COUNT_KEYS: (keyof Counts)[] = [
  'getTree',
  'storageSet',
  'sendExecute',
  'sendSnapshot',
  'sendChanged',
  'publishes',
  'snapshotCalls',
  'applySnapshot',
  'projectGroups',
  'mutations',
]

function delta(before: Counts): Counts {
  const result = emptyCounts()
  for (const key of COUNT_KEYS)
    result[key] = fake.counts[key] - before[key]
  return result
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/** Wait until the counters stop moving (debounce + echo cycles drain). */
async function settle(): Promise<void> {
  let previous = ''
  for (let round = 0; round < 25; round++) {
    await sleep(30)
    const current = JSON.stringify(fake.counts)
    if (current === previous)
      return
    previous = current
  }
}

function installMemory(tree: BookmarkNode[]): MemoryBookmarks {
  const memory = new MemoryBookmarks(tree)
  fake.state.memory = memory
  fake.state.stored = structuredClone(demoData())
  memory.onChange(() => {
    for (const event of fake.bookmarkEvents)
      event.fire()
  })
  return memory
}

function stubWindow(): void {
  vi.stubGlobal('window', {
    addEventListener: () => {},
    removeEventListener: () => {},
  })
}

function isCommand(value: unknown): value is Command {
  return typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
}

async function nativeHarness(): Promise<Harness> {
  stubWindow()
  const memory = installMemory(demoTree())
  const coordinator = new BookmarkCoordinator(nativeBookmarks(), nativePersistence(), SETTINGS_DEFAULTS)
  // Mirrors background.ts: subscribe -> broadcast, requests -> coordinator.
  coordinator.subscribe((snapshot, sourceId) => {
    fake.counts.publishes++
    void browser.runtime.sendMessage({
      scope: MESSAGE_SCOPE,
      kind: 'changed',
      snapshot,
      source: sourceId,
    }).catch(() => undefined)
  })
  fake.state.background = async (message) => {
    await coordinator.ready
    try {
      if (message.kind === 'snapshot') {
        fake.counts.snapshotCalls++
        return { ok: true, snapshot: await coordinator.snapshot() }
      }
      if (message.kind === 'execute' && isCommand(message.command)) {
        const source = typeof message.source === 'string'
          ? message.source
          : undefined
        return { ok: true, result: await coordinator.execute(message.command, source) }
      }
      return { ok: false, error: 'Missing bookmark command.' }
    }
    catch (error) {
      return {
        ok: false,
        error: error instanceof Error
          ? error.message
          : 'failed',
      }
    }
  }
  await coordinator.ready
  const client = createNativeClient()
  let appliedRevision: number | undefined
  client.subscribe((snapshot) => {
    appliedRevision = snapshot.revision
    fake.counts.applySnapshot++
  })
  const initial = await client.snapshot()
  appliedRevision = initial.revision
  const groups = projectGroups(initial)
  resetCounts()
  return {
    initial,
    groups,
    resetCounts,
    async execute(command) {
      const result = await client.execute(command)
      if (result.changed) {
        appliedRevision = result.snapshot.revision
        fake.counts.applySnapshot++
      }
      return result
    },
    async snapshotOnce() {
      const snapshot = await client.snapshot()
      if (snapshot.revision !== appliedRevision) {
        appliedRevision = snapshot.revision
        fake.counts.applySnapshot++
      }
      return snapshot
    },
    async externalUpdate() {
      await memory.update('steam', { title: 'Externally edited' })
    },
    dispose() {
      client.dispose()
      coordinator.dispose()
      fake.state.background = undefined
    },
  }
}

class CountingBookmarks implements BookmarkPort {
  constructor(private readonly inner: MemoryBookmarks) {}
  async getTree() {
    fake.counts.getTree++
    return this.inner.getTree()
  }

  async create(details: Parameters<BookmarkPort['create']>[0]) {
    fake.counts.mutations++
    return this.inner.create(details)
  }

  async update(id: string, changes: Parameters<BookmarkPort['update']>[1]) {
    fake.counts.mutations++
    return this.inner.update(id, changes)
  }

  async move(id: string, destination: Parameters<BookmarkPort['move']>[1]) {
    fake.counts.mutations++
    return this.inner.move(id, destination)
  }

  async remove(id: string, recursive: boolean) {
    fake.counts.mutations++
    return this.inner.remove(id, recursive)
  }

  onChange(listener: () => void) {
    return this.inner.onChange(listener)
  }
}

class CountingPersistence implements PersistencePort {
  constructor(private readonly inner: MemoryPersistence) {}
  async read() {
    return this.inner.read()
  }

  async write(data: Parameters<PersistencePort['write']>[0]) {
    fake.counts.storageSet++
    return this.inner.write(data)
  }
}

async function directHarness(): Promise<Harness> {
  const memory = installMemory(demoTree())
  const bookmarks = new CountingBookmarks(memory)
  const persistence = new CountingPersistence(new MemoryPersistence(structuredClone(demoData())))
  const coordinator = new BookmarkCoordinator(bookmarks, persistence, SETTINGS_DEFAULTS, 'preview')
  // Mirrors preview.ts: publish -> notify with carried snapshot, originator skipped.
  const clientId = 'direct-harness-client'
  let appliedRevision: number | undefined
  coordinator.subscribe((snapshot, sourceId) => {
    fake.counts.publishes++
    if (sourceId === clientId)
      return
    appliedRevision = snapshot.revision
    fake.counts.applySnapshot++
  })
  await coordinator.ready
  const initial = await coordinator.snapshot()
  appliedRevision = initial.revision
  const groups = projectGroups(initial)
  resetCounts()
  return {
    initial,
    groups,
    resetCounts,
    async execute(command) {
      const result = await coordinator.execute(command, clientId)
      if (result.changed) {
        appliedRevision = result.snapshot.revision
        fake.counts.applySnapshot++
      }
      return result
    },
    async snapshotOnce() {
      fake.counts.snapshotCalls++
      const snapshot = await coordinator.snapshot()
      if (snapshot.revision !== appliedRevision) {
        appliedRevision = snapshot.revision
        fake.counts.applySnapshot++
      }
      return snapshot
    },
    async externalUpdate() {
      await memory.update('steam', { title: 'Externally edited' })
    },
    dispose() {
      coordinator.dispose()
    },
  }
}

interface Scenario {
  label: string
  run: (harness: Harness) => Promise<void>
}

function scenarios(): Scenario[] {
  return [
    {
      label: 'node.update changed',
      run: async h => void await h.execute({
        type: 'node.update',
        id: 'steam',
        title: 'Steam 2',
        url: 'https://store.steampowered.com/',
      }),
    },
    {
      label: 'node.update no-op',
      run: async h => void await h.execute({
        type: 'node.update',
        id: 'steam',
        title: 'Steam',
        url: 'https://store.steampowered.com/',
      }),
    },
    {
      label: 'node.move changed',
      run: async h => void await h.execute({ type: 'node.move', id: 'steam', parentId: 'work' }),
    },
    {
      label: 'node.move no-op',
      run: async h => void await h.execute({ type: 'node.move', id: 'steam', parentId: 'bar' }),
    },
    {
      label: 'tile.appearance changed',
      run: async h => void await h.execute({
        type: 'tile.appearance',
        id: 'steam',
        patch: { size: 'small' },
      }),
    },
    {
      label: 'tile.appearance no-op',
      run: async h => void await h.execute({
        type: 'tile.appearance',
        id: 'steam',
        patch: { size: 'large' },
      }),
    },
    {
      label: 'settings.update changed',
      run: async h => void await h.execute({
        type: 'settings.update',
        patch: { density: 'compact' },
      }),
    },
    {
      label: 'settings.update no-op',
      run: async h => void await h.execute({
        type: 'settings.update',
        patch: { density: 'comfortable' },
      }),
    },
    {
      label: 'settings.update language',
      run: async h => void await h.execute({
        type: 'settings.update',
        patch: { language: 'de' },
      }),
    },
    {
      label: 'layout.commit within-folder',
      run: async h => void await h.execute({
        type: 'layout.commit',
        layouts: {
          bar: h.groups[0].layout.map(entry => ({ ...entry, x: entry.x + 5 })),
        },
      }),
    },
    {
      label: 'layout.commit identical',
      run: async h => void await h.execute({
        type: 'layout.commit',
        layouts: { bar: h.initial.layouts.bar },
      }),
    },
    {
      label: 'layout.commit cross-folder',
      run: async h => void await h.execute({
        type: 'layout.commit',
        layouts: {
          bar: h.groups[0].layout.filter(entry => entry.i !== 'steam'),
          work: [
            ...h.groups[1].layout,
            { i: 'steam', x: 4, y: 0, w: 4, h: 4 },
          ],
        },
      }),
    },
    {
      label: 'node.remove',
      run: async h => void await h.execute({ type: 'node.remove', id: 'steam' }),
    },
    {
      label: 'undo delete',
      run: async (h) => {
        const removed = await h.execute({ type: 'node.remove', id: 'steam' })
        await settle()
        h.resetCounts()
        await h.execute({ type: 'undo', id: removed.notice!.undoId! })
      },
    },
    {
      label: 'undo move',
      run: async (h) => {
        const moved = await h.execute({ type: 'node.move', id: 'steam', parentId: 'work' })
        await settle()
        h.resetCounts()
        await h.execute({ type: 'undo', id: moved.notice!.undoId! })
      },
    },
    {
      label: 'undo update',
      run: async (h) => {
        const updated = await h.execute({
          type: 'node.update',
          id: 'steam',
          title: 'Steam 2',
          url: 'https://store.steampowered.com/',
        })
        await settle()
        h.resetCounts()
        await h.execute({ type: 'undo', id: updated.notice!.undoId! })
      },
    },
    {
      label: 'layout.reset + undo layouts',
      run: async (h) => {
        const reset = await h.execute({ type: 'layout.reset' })
        await settle()
        h.resetCounts()
        await h.execute({ type: 'undo', id: reset.notice!.undoId! })
      },
    },
    {
      label: 'snapshot only',
      run: async h => void await h.snapshotOnce(),
    },
    {
      label: 'external change',
      run: async h => h.externalUpdate(),
    },
  ]
}

function formatRow(path: string, label: string, counts: Counts, ms: number): string {
  return [
    path,
    label,
    counts.getTree,
    counts.storageSet,
    counts.mutations,
    counts.sendExecute,
    counts.sendSnapshot,
    counts.sendChanged,
    counts.publishes,
    counts.snapshotCalls,
    counts.applySnapshot,
    counts.projectGroups,
    ms.toFixed(1),
  ].join(' | ')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('perf baseline harness smoke (always on)', () => {
  it('runs a native settings update through the fake browser', async () => {
    const harness = await nativeHarness()
    try {
      const result = await harness.execute({
        type: 'settings.update',
        patch: { density: 'compact' },
      })
      expect(result.changed).toBe(true)
      expect(result.snapshot.settings.density).toBe('compact')
    }
    finally {
      harness.dispose()
    }
  })

  it('keeps a native no-op silent: no write, publish, broadcast, or apply', async () => {
    const harness = await nativeHarness()
    try {
      const result = await harness.execute({
        type: 'settings.update',
        patch: { density: 'comfortable' },
      })
      await settle()
      expect(result.changed).toBe(false)
      expect(fake.counts.storageSet).toBe(0)
      expect(fake.counts.publishes).toBe(0)
      expect(fake.counts.sendChanged).toBe(0)
      expect(fake.counts.sendSnapshot).toBe(0)
      expect(fake.counts.applySnapshot).toBe(0)
    }
    finally {
      harness.dispose()
    }
  })

  it('applies a changed update once at the originator and once at a second client', async () => {
    const harness = await nativeHarness()
    const second = createNativeClient()
    let secondApplies = 0
    const unsubscribe = second.subscribe(() => {
      secondApplies++
    })
    try {
      await harness.execute({
        type: 'settings.update',
        patch: { density: 'compact' },
      })
      await settle()
      expect(secondApplies).toBe(1)
      expect(fake.counts.applySnapshot).toBe(1)
      expect(fake.counts.sendChanged).toBe(1)
      expect(fake.counts.sendSnapshot).toBe(0)
    }
    finally {
      unsubscribe()
      second.dispose()
      harness.dispose()
    }
  })
})

describe.skipIf(process.env.PERF_BASELINE !== '1')('perf baseline (PERF_BASELINE=1)', () => {
  it('prints the command matrix for native and direct paths', async () => {
    const lines = [
      'path | scenario | getTree | storageSet | mutations | sendExecute | sendSnapshot | sendChanged | publishes | snapshotCalls | applySnapshot | projectGroups | runMs(pre-settle)',
    ]
    for (const [path, make] of [
      ['native', nativeHarness],
      ['direct', directHarness],
    ] as const) {
      for (const scenario of scenarios()) {
        const harness = await make()
        try {
          const before = { ...fake.counts }
          const started = performance.now()
          await scenario.run(harness)
          const ms = performance.now() - started
          await settle()
          const counts = delta(before)
          lines.push(formatRow(path, scenario.label, counts, ms))
        }
        finally {
          harness.dispose()
        }
      }
    }
    process.stdout.write(`${lines.join('\n')}\n`)
    expect(lines.length).toBeGreaterThan(1)
  }, 300_000)

  it('times projection and snapshot on a large tree', async () => {
    const folders: BookmarkNode[] = []
    for (let folderIndex = 0; folderIndex < 40; folderIndex++) {
      const children: BookmarkNode[] = []
      for (let linkIndex = 0; linkIndex < 50; linkIndex++) {
        children.push({
          id: `folder-${folderIndex}-link-${linkIndex}`,
          parentId: `folder-${folderIndex}`,
          title: `Link ${linkIndex}`,
          url: 'https://example.com/',
        })
      }
      folders.push({
        id: `folder-${folderIndex}`,
        parentId: 'bar',
        title: `Folder ${folderIndex}`,
        children,
      })
    }
    const tree: BookmarkNode[] = [
      {
        id: 'root',
        title: '',
        children: [
          {
            id: 'bar',
            parentId: 'root',
            title: 'Bookmarks bar',
            folderType: 'bookmarks-bar',
            children: folders,
          },
        ],
      },
    ]
    const memory = installMemory(tree)
    const coordinator = new BookmarkCoordinator(
      new CountingBookmarks(memory),
      new CountingPersistence(new MemoryPersistence(structuredClone(demoData()))),
      SETTINGS_DEFAULTS,
      'preview',
    )
    try {
      await coordinator.ready
      const snapshot = await coordinator.snapshot()
      const projectStarted = performance.now()
      for (let run = 0; run < 5; run++)
        projectGroups(snapshot)
      const projectMs = (performance.now() - projectStarted) / 5
      const snapshotStarted = performance.now()
      for (let run = 0; run < 5; run++)
        await coordinator.snapshot()
      const snapshotMs = (performance.now() - snapshotStarted) / 5
      process.stdout.write(`large-tree (2000 bookmarks) | projectGroups avg ms ${projectMs.toFixed(1)} | snapshot avg ms ${snapshotMs.toFixed(1)}\n`)
      expect(projectMs).toBeGreaterThan(0)
    }
    finally {
      coordinator.dispose()
    }
  }, 120_000)
})
