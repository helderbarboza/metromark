import type { HistoryState, LocalMaps } from '$lib/history'
import type {
  AppData,
  Appearance,
  BookmarkNode,
  BookmarkPort,
  Command,
  CommandResult,
  HistoryEntry,
  HistoryStore,
  HistorySummary,
  Layout,
  Notice,
  PersistencePort,
  Settings,
  Snapshot,
} from '$lib/types'
import { normalizeImageBackgroundSettings, validateBackgroundUrl } from '$lib/background-image'
import { APPEARANCE_DEFAULTS, BackgroundFitSchema, BackgroundModeSchema, DensitySchema, GridViewSchema, LanguageSettingSchema, PlaybackRateSchema, PlaylistOrderSchema, ShaderQualitySchema } from '$lib/config'
import { isLayoutable } from '$lib/folder-preview'
import { pruneGroupMarks, sanitizeGroupMarks } from '$lib/groups'
import { applyHistoryDiff, diffHistoryState, HISTORY_MAX_BYTES, HISTORY_MAX_ENTRIES, HISTORY_SCHEMA, historyEntrySize, sanitizeHistory } from '$lib/history'
import { allowsLargeSize, effectiveTileSize, freePosition, GRID_VIEW_IDS, gridViewDef, reconcileLayout, SIZES, validateLayout } from '$lib/layout'
import { applyLocale, getT } from '$lib/locale'
import { canAddTo, canModify, flatten, indexTree, isBookmark, isFolder, projectGroups } from '$lib/tree'
import { parseYouTubeBackgroundTarget } from '$lib/youtube'
import * as v from 'valibot'

export function emptyData(settings: Settings): AppData {
  return {
    schema: 2,
    appearance: {},
    layouts: {},
    dockLayouts: {},
    groups: {},
    settings: { ...settings },
  }
}

interface PerformResult {
  changed: boolean
  notice?: Notice
  treeMutated?: boolean
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function sameLayout(a: Layout | undefined, b: Layout | undefined): boolean {
  if (!a || !b)
    return a === b
  return a.length === b.length
    && a.every((item, index) => {
      const other = b[index]
      return item.i === other.i && item.x === other.x && item.y === other.y && item.w === other.w && item.h === other.h
    })
}

function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value)
}

function isHexColorOrEmpty(value: string): boolean {
  return value === '' || isHexColor(value)
}

const RGB_COLOR = /^rgb\((\d{1,3}) (\d{1,3}) (\d{1,3})(?: \/ (\d+(?:\.\d+)?))?\)$/
const HSL_COLOR = /^hsl\((\d{1,3}) (\d{1,3})% (\d{1,3})%(?: \/ (\d+(?:\.\d+)?))?\)$/

// Background colors come from the color picker, which emits `#rrggbb` and
// space-separated `rgb()`/`hsl()` (see `formatColor` in the color-picker).
function isBackgroundColor(value: string): boolean {
  if (value === '' || isHexColor(value))
    return true
  const rgb = RGB_COLOR.exec(value)
  if (rgb)
    return rgb.slice(1, 4).every(channel => Number(channel) <= 255)
      && (rgb[4] === undefined || Number(rgb[4]) <= 1)
  const hsl = HSL_COLOR.exec(value)
  if (hsl)
    return Number(hsl[1]) < 360 && Number(hsl[2]) <= 100 && Number(hsl[3]) <= 100
      && (hsl[4] === undefined || Number(hsl[4]) <= 1)
  return false
}

function checkedColorIndex(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 7)
    throw new Error(getT().errors.colorIndexRange())
  return value
}

function checkedColor(value: string): string {
  if (!isHexColorOrEmpty(value))
    throw new Error(getT().errors.hexColor())
  return value
}

type ColorAppearance = Pick<Appearance, 'colorIndex' | 'color'>

function checkedAppearance(patch: ColorAppearance): ColorAppearance {
  const appearance: ColorAppearance = {}
  if (patch.colorIndex !== undefined)
    appearance.colorIndex = checkedColorIndex(patch.colorIndex)
  if (patch.color !== undefined)
    appearance.color = checkedColor(patch.color)
  return appearance
}

type ColorBackground = Extract<Settings['background'], { type: 'color' }>
type ImageBackground = Extract<Settings['background'], { type: 'image' }>
type YoutubeBackground = Extract<Settings['background'], { type: 'youtube' }>
type ShaderBackground = Extract<Settings['background'], { type: 'shader' }>

function isUnitInterval(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

function isParallaxZoomInRange(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 4
}

function checkedOptionalBoolean(value: unknown, message: string): void {
  if (value !== undefined && typeof value !== 'boolean')
    throw new Error(message)
}

function checkedOptionalFit(value: unknown, message: string): void {
  if (value !== undefined && !v.is(BackgroundFitSchema, value))
    throw new Error(message)
}

function checkedOptionalColor(value: string | undefined): void {
  if (value !== undefined && !isBackgroundColor(value))
    throw new Error(getT().errors.colorFormat())
}

function checkedOptionalOpacity(value: unknown, message: string): void {
  if (value !== undefined && !isUnitInterval(value))
    throw new Error(message)
}

function checkedOptionalParallaxZoom(value: unknown): void {
  if (value !== undefined && !isParallaxZoomInRange(value))
    throw new Error(getT().errors.invalidParallaxZoom())
}

function validateColorBackground(background: ColorBackground): void {
  checkedOptionalBoolean(background.auto, getT().errors.invalidBackgroundMode())
  checkedOptionalColor(background.color)
}

function validateImageBackground(background: ImageBackground): void {
  if (typeof background.url !== 'string')
    throw new TypeError(getT().errors.invalidBackgroundImage())
  try {
    validateBackgroundUrl(background.url)
  }
  catch (error) {
    throw new Error(error instanceof Error
      ? error.message
      : getT().errors.invalidBackgroundImage())
  }
  checkedOptionalFit(background.fit, getT().errors.invalidImageFit())
  checkedOptionalOpacity(background.opacity, getT().errors.invalidImageOpacity())
  checkedOptionalBoolean(background.parallax, getT().errors.invalidParallax())
  checkedOptionalParallaxZoom(background.parallaxZoom)
  checkedOptionalBoolean(background.auto, getT().errors.invalidBackgroundMode())
  checkedOptionalColor(background.color)
}

function validateYoutubeBackground(background: YoutubeBackground): void {
  if (typeof background.url !== 'string')
    throw new TypeError(getT().errors.invalidYoutubeUrl())
  if (background.url.trim() !== '' && parseYouTubeBackgroundTarget(background.url) === null)
    throw new Error(getT().errors.invalidYoutubeUrl())
  checkedOptionalFit(background.fit, getT().errors.invalidYoutubeFit())
  checkedOptionalOpacity(background.opacity, getT().errors.invalidYoutubeOpacity())
  checkedOptionalBoolean(background.parallax, getT().errors.invalidParallax())
  checkedOptionalParallaxZoom(background.parallaxZoom)
  if (background.playbackRate !== undefined && !v.is(PlaybackRateSchema, background.playbackRate))
    throw new Error(getT().errors.invalidYoutubePlaybackRate())
  if (background.playlistOrder !== undefined && !v.is(PlaylistOrderSchema, background.playlistOrder))
    throw new Error(getT().errors.invalidPlaylistOrder())
  checkedOptionalBoolean(background.paused, getT().errors.invalidBackgroundSetting())
  checkedOptionalBoolean(background.auto, getT().errors.invalidBackgroundMode())
  checkedOptionalColor(background.color)
}

function validateShaderBackground(background: ShaderBackground): void {
  if (background.shaderId !== undefined && typeof background.shaderId !== 'string')
    throw new Error(getT().errors.invalidBackgroundSetting())
  if (background.speed !== undefined && (typeof background.speed !== 'number' || !Number.isFinite(background.speed) || background.speed < 0))
    throw new Error(getT().errors.invalidShaderSpeed())
  if (background.targetFps !== undefined && (typeof background.targetFps !== 'number' || !Number.isFinite(background.targetFps)))
    throw new Error(getT().errors.invalidShaderFps())
  checkedOptionalOpacity(background.opacity, getT().errors.invalidShaderOpacity())
  checkedOptionalBoolean(background.mouseInteraction, getT().errors.invalidShaderMouse())
  checkedOptionalBoolean(background.parallax, getT().errors.invalidParallax())
  checkedOptionalParallaxZoom(background.parallaxZoom)
  if (background.renderScale !== undefined && (typeof background.renderScale !== 'number' || !Number.isFinite(background.renderScale) || background.renderScale < 0.25 || background.renderScale > 1.5))
    throw new Error(getT().errors.invalidShaderRenderScale())
  if (background.quality !== undefined && !v.is(ShaderQualitySchema, background.quality))
    throw new Error(getT().errors.invalidShaderQuality())
  checkedOptionalBoolean(background.paused, getT().errors.invalidBackgroundSetting())
  checkedOptionalBoolean(background.auto, getT().errors.invalidBackgroundMode())
  checkedOptionalColor(background.color)
}

function validateBackgroundPatch(background: Settings['background']): void {
  if (background.type === 'color')
    validateColorBackground(background)
  else if (background.type === 'image')
    validateImageBackground(background)
  else if (background.type === 'youtube')
    validateYoutubeBackground(background)
  else
    validateShaderBackground(background)
}

function validateSettingsPatch(patch: Partial<Settings>): void {
  if (patch.density !== undefined && !v.is(DensitySchema, patch.density))
    throw new Error(getT().errors.invalidDensity())
  if (patch.gridView !== undefined && !v.is(GridViewSchema, patch.gridView))
    throw new Error(getT().errors.invalidGridView())
  checkedOptionalBoolean(patch.showDomains, getT().errors.invalidDomainSetting())
  checkedOptionalBoolean(patch.originalFavicons, getT().errors.invalidFaviconSetting())
  if (patch.language !== undefined && !v.is(LanguageSettingSchema, patch.language))
    throw new Error(getT().errors.invalidLanguage())
  if (patch.backgroundMode !== undefined
    && !v.is(BackgroundModeSchema, patch.backgroundMode)) {
    throw new Error(getT().errors.invalidBackgroundMode())
  }
  if (patch.background !== undefined)
    validateBackgroundPatch(patch.background)
}

interface EmittedSnapshot {
  snapshot: Snapshot
  treeKey: string
  appearanceKey: string
  layoutsKey: string
  groupsKey: string
  settingsKey: string
  historyKey: string
}

export class BookmarkCoordinator {
  private data: AppData
  private history: HistoryStore = { schema: HISTORY_SCHEMA, entries: [], cursor: 0 }
  private tree: BookmarkNode[] = []
  private revisionWithRandomRestartEpoch = crypto.getRandomValues(new Uint32Array(1))[0]
  private tail: Promise<unknown> = Promise.resolve()
  private listeners = new Set<(snapshot: Snapshot, sourceId?: string) => void>()
  private emitted: EmittedSnapshot | undefined
  private lastPublishedTreeKey: string | undefined
  private unsubscribe: () => void
  private timer: ReturnType<typeof setTimeout> | undefined
  private disposed = false
  readonly ready: Promise<void>

  constructor(
    private bookmarks: BookmarkPort,
    private persistence: PersistencePort,
    private readonly settings: Settings,
    readonly mode: 'preview' | 'extension' = 'extension',
  ) {
    this.data = emptyData(settings)
    this.unsubscribe = bookmarks.onChange(() => {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => {
        void this.exclusive(async () => {
          if (this.disposed)
            return
          await this.refresh()
          const recovered = await this.recoverHistory()
          if (recovered)
            await this.saveHistory()
          if (recovered || this.treeKeyOf(this.tree) !== this.lastPublishedTreeKey)
            this.publish()
        }).catch((error: unknown) => console.error('Bookmark refresh failed:', error))
      }, 25)
    })
    this.ready = this.exclusive(async () => {
      const stored = await persistence.read()
      if (stored) {
        this.data = {
          ...emptyData(this.settings),
          appearance: stored.appearance ?? {},
          layouts: stored.layouts ?? {},
          dockLayouts: stored.dockLayouts ?? {},
          groups: sanitizeGroupMarks(stored.groups),
          schema: 2,
          settings: normalizeImageBackgroundSettings({
            ...this.settings,
            ...stored.settings,
          }),
        }
      }
      const storedHistory = await persistence.readHistory?.()
      if (storedHistory)
        this.history = sanitizeHistory(storedHistory)
      await this.refresh()
      applyLocale(this.data.settings.language, { persist: false })
      if (await this.recoverHistory())
        await this.saveHistory()
      this.lastPublishedTreeKey = this.treeKeyOf(this.tree)
      this.emitSnapshot()
    })
  }

  private async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.tail.then(operation, operation)
    this.tail = next.catch(() => undefined)
    return next
  }

  private async refresh() {
    this.tree = await this.bookmarks.getTree()
    this.data.groups = pruneGroupMarks(this.tree, this.data.groups)
  }

  private treeKeyOf(tree: BookmarkNode[]): string {
    return JSON.stringify(tree)
  }

  private emitSnapshot(): Snapshot {
    const next = this.currentSnapshot()
    const keys = {
      treeKey: JSON.stringify(next.tree),
      appearanceKey: JSON.stringify(next.appearance),
      layoutsKey: JSON.stringify(next.layouts),
      groupsKey: JSON.stringify(next.groups),
      settingsKey: JSON.stringify(next.settings),
      historyKey: JSON.stringify([next.undos, next.redos]),
    }
    const previous = this.emitted
    if (
      previous
      && keys.treeKey === previous.treeKey
      && keys.appearanceKey === previous.appearanceKey
      && keys.layoutsKey === previous.layoutsKey
      && keys.groupsKey === previous.groupsKey
      && keys.settingsKey === previous.settingsKey
      && keys.historyKey === previous.historyKey
    ) {
      return previous.snapshot
    }
    if (previous)
      this.revisionWithRandomRestartEpoch++
    const shared: Snapshot = {
      ...next,
      tree: previous && keys.treeKey === previous.treeKey
        ? previous.snapshot.tree
        : next.tree,
      appearance: previous && keys.appearanceKey === previous.appearanceKey
        ? previous.snapshot.appearance
        : next.appearance,
      layouts: previous && keys.layoutsKey === previous.layoutsKey
        ? previous.snapshot.layouts
        : next.layouts,
      groups: previous && keys.groupsKey === previous.groupsKey
        ? previous.snapshot.groups
        : next.groups,
      settings: previous && keys.settingsKey === previous.settingsKey
        ? previous.snapshot.settings
        : next.settings,
      undos: previous && keys.historyKey === previous.historyKey
        ? previous.snapshot.undos
        : next.undos,
      redos: previous && keys.historyKey === previous.historyKey
        ? previous.snapshot.redos
        : next.redos,
      revision: this.revisionWithRandomRestartEpoch,
    }
    this.emitted = { snapshot: shared, ...keys }
    return shared
  }

  private async save() { await this.persistence.write(structuredClone(this.data)) }

  private publish(sourceId?: string): Snapshot {
    const snapshot = this.emitSnapshot()
    this.lastPublishedTreeKey = this.emitted?.treeKey
    for (const listener of this.listeners)
      listener(snapshot, sourceId)
    return snapshot
  }

  subscribe(listener: (snapshot: Snapshot, sourceId?: string) => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  dispose() {
    this.disposed = true
    clearTimeout(this.timer)
    this.unsubscribe()
    this.listeners.clear()
  }

  private node(id: string): BookmarkNode {
    if (typeof id !== 'string')
      throw new TypeError(getT().errors.invalidIdentifier())
    const node = indexTree(this.tree).get(id)
    if (!node)
      throw new Error(getT().errors.noLongerExists())
    return node
  }

  private editable(id: string) {
    const node = this.node(id)
    if (!canModify(node, this.tree))
      throw new Error(getT().errors.readOnly())
    return node
  }

  private destination(id: string) {
    const node = this.node(id)
    if (!canAddTo(node, this.tree))
      throw new Error(getT().errors.protectedDestination())
    return node
  }

  private title(value: string, { allowEmpty = false } = {}): string {
    if (typeof value !== 'string')
      throw new TypeError(getT().errors.giveName())
    const title = value.trim()
    if (!title && !allowEmpty)
      throw new Error(getT().errors.giveName())
    if (value.length > 2048)
      throw new Error(getT().errors.nameTooLong())
    return title
  }

  private checkMove(node: BookmarkNode, parentId: string) {
    this.destination(parentId)
    if (flatten([node]).some(child => child.id === parentId))
      throw new Error(getT().errors.cannotMoveIntoSelf())
  }

  private viewDefs() {
    return GRID_VIEW_IDS.map(gridViewDef)
  }

  private otherDefs() {
    return this.viewDefs().filter(def => def.id !== gridViewDef(this.data.settings.gridView).id)
  }

  private activeDef() {
    return gridViewDef(this.data.settings.gridView)
  }

  private activeKey(): 'layouts' | 'dockLayouts' {
    return this.activeDef().layoutsKey
  }

  private activeRows(): number {
    return this.activeDef().rows
  }

  private inactiveKey(): 'layouts' | 'dockLayouts' {
    return this.otherDefs()[0]?.layoutsKey ?? 'dockLayouts'
  }

  private inactiveRows(): number {
    return this.otherDefs()[0]?.rows ?? this.activeRows()
  }

  private tileDimensions(id: string, rows: number): [number, number] {
    return SIZES[effectiveTileSize(this.data.appearance[id]?.size ?? APPEARANCE_DEFAULTS.size, rows)]
  }

  private removeFromAllViews(ids: ReadonlySet<string>): void {
    for (const def of this.viewDefs()) {
      const map = { ...this.data[def.layoutsKey] }
      for (const [groupId, layout] of Object.entries(map))
        map[groupId] = layout.filter(item => !ids.has(item.i))
      this.data[def.layoutsKey] = map
    }
  }

  private reconcileGroupInAllViews(parentId: string, children: BookmarkNode[]): void {
    for (const def of this.viewDefs()) {
      this.data[def.layoutsKey][parentId] = reconcileLayout(
        children,
        this.data[def.layoutsKey][parentId],
        this.data.appearance,
        def.rows,
      )
    }
  }

  private mirrorMovedTileInInactiveView(nodeId: string, sourceId: string, destinationId: string): void {
    const other = this.inactiveKey()
    const otherRows = this.inactiveRows()
    const otherMap = this.data[other]
    const otherSource = (otherMap[sourceId] ?? []).filter(item => item.i !== nodeId)
    const otherDest = (otherMap[destinationId] ?? []).filter(item => item.i !== nodeId)
    const [w, h] = this.tileDimensions(nodeId, otherRows)
    this.data[other] = {
      ...otherMap,
      [sourceId]: otherSource,
      [destinationId]: [
        ...otherDest,
        freePosition(otherDest, { i: nodeId, x: 0, y: 0, w, h }, otherRows),
      ],
    }
  }

  private mirrorDraggedTileInInactiveView(nodeId: string, destinationId: string): void {
    const other = this.inactiveKey()
    const otherRows = this.inactiveRows()
    const otherMap = { ...this.data[other] }
    for (const [groupId, layout] of Object.entries(otherMap))
      otherMap[groupId] = layout.filter(item => item.i !== nodeId)
    const [w, h] = this.tileDimensions(nodeId, otherRows)
    const dest = otherMap[destinationId] ?? []
    otherMap[destinationId] = [
      ...dest,
      freePosition(dest, { i: nodeId, x: 0, y: 0, w, h }, otherRows),
    ]
    this.data[other] = otherMap
  }

  private historySummaries(): { undos: HistorySummary[], redos: HistorySummary[] } {
    const summary = (entry: HistoryEntry): HistorySummary => ({ id: entry.id, label: entry.label })
    return {
      undos: this.history.entries.slice(0, this.history.cursor).map(summary),
      redos: this.history.entries.slice(this.history.cursor).map(summary),
    }
  }

  private currentSnapshot(): Snapshot {
    return structuredClone({
      tree: this.tree,
      appearance: this.data.appearance,
      layouts: this.data[this.activeKey()],
      groups: this.data.groups,
      settings: this.data.settings,
      revision: this.revisionWithRandomRestartEpoch,
      mode: this.mode,
      ...this.historySummaries(),
    })
  }

  async snapshot(): Promise<Snapshot> {
    return this.exclusive(async () => {
      await this.refresh()
      if (await this.recoverHistory())
        await this.saveHistory()
      return this.emitSnapshot()
    })
  }

  private captureHistoryState(): HistoryState {
    return {
      tree: structuredClone(this.tree),
      appearance: structuredClone(this.data.appearance),
      layouts: structuredClone(this.data.layouts),
      dockLayouts: structuredClone(this.data.dockLayouts),
      groups: structuredClone(this.data.groups),
    }
  }

  private localMaps(): LocalMaps {
    return {
      appearance: this.data.appearance,
      layouts: this.data.layouts,
      dockLayouts: this.data.dockLayouts,
      groups: this.data.groups,
    }
  }

  private historyDestination(ancestors: string[]): string | undefined {
    const nodes = indexTree(this.tree)
    for (const id of ancestors) {
      const node = nodes.get(id)
      if (node && canAddTo(node, this.tree))
        return id
    }
    for (const root of this.tree) {
      for (const child of root.children ?? []) {
        if (canAddTo(child, this.tree))
          return child.id
      }
    }
    return undefined
  }

  private async saveHistory() {
    await this.persistence.writeHistory?.(structuredClone(this.history))
  }

  private pushHistory(entry: HistoryEntry): boolean {
    if (historyEntrySize(entry) > HISTORY_MAX_BYTES)
      return false
    this.history.entries = this.history.entries.slice(0, this.history.cursor)
    this.history.entries.push(entry)
    this.history.cursor = this.history.entries.length
    while (this.history.entries.length > HISTORY_MAX_ENTRIES) {
      this.history.entries.shift()
      this.history.cursor--
    }
    let total = this.history.entries.reduce((sum, item) => sum + historyEntrySize(item), 0)
    while (total > HISTORY_MAX_BYTES && this.history.entries.length > 1) {
      const removed = this.history.entries.shift()!
      total -= historyEntrySize(removed)
      this.history.cursor--
    }
    return true
  }

  private async recoverHistory(): Promise<boolean> {
    let changed = false
    for (const entry of this.history.entries) {
      if (!entry.pending)
        continue
      const direction = entry.pending
      await applyHistoryDiff(entry.diff, direction, {
        bookmarks: this.bookmarks,
        local: this.localMaps(),
        destination: ancestors => this.historyDestination(ancestors),
      }, entry.ids)
      await this.save()
      entry.pending = undefined
      this.history.cursor = Math.max(0, Math.min(
        this.history.cursor + (direction === 'undo'
          ? -1
          : 1),
        this.history.entries.length,
      ))
      changed = true
    }
    return changed
  }

  private async applyEntry(entry: HistoryEntry, direction: 'undo' | 'redo'): Promise<Notice> {
    entry.pending = direction
    await this.saveHistory()
    const result = await applyHistoryDiff(entry.diff, direction, {
      bookmarks: this.bookmarks,
      local: this.localMaps(),
      destination: ancestors => this.historyDestination(ancestors),
    }, entry.ids)
    await this.save()
    entry.pending = undefined
    this.history.cursor += direction === 'undo'
      ? -1
      : 1
    await this.saveHistory()
    await this.refresh()
    if (result.skipped > 0) {
      return {
        message: getT().notices.partialUndo(),
        tone: 'info',
        undoId: entry.id,
      }
    }
    return { message: entry.label, undoId: entry.id }
  }

  private async undoEntry(id: string): Promise<Notice> {
    const entry = this.history.entries[this.history.cursor - 1]
    if (entry === undefined || entry.id !== id)
      throw new Error(getT().errors.undoOutdated())
    return this.applyEntry(entry, 'undo')
  }

  private async redoEntry(id: string): Promise<Notice> {
    const entry = this.history.entries[this.history.cursor]
    if (entry === undefined || entry.id !== id)
      throw new Error(getT().errors.redoOutdated())
    return this.applyEntry(entry, 'redo')
  }

  private async clearHistory() {
    this.history = { schema: HISTORY_SCHEMA, entries: [], cursor: 0 }
    await this.saveHistory()
  }

  async execute(command: Command, sourceId?: string): Promise<CommandResult> {
    return this.exclusive(async () => {
      if (typeof command?.type !== 'string')
        throw new TypeError(getT().errors.invalidCommand())
      const settingsOnlySkippingTreeRefreshAndPreparedRecovery = command.type === 'settings.update'
      const tracksHistory = !settingsOnlySkippingTreeRefreshAndPreparedRecovery
        && command.type !== 'undo'
        && command.type !== 'redo'
        && command.type !== 'factory.reset'
      let recoveryChanged = false
      if (!settingsOnlySkippingTreeRefreshAndPreparedRecovery) {
        await this.refresh()
        recoveryChanged = await this.recoverHistory()
        if (recoveryChanged)
          await this.saveHistory()
      }
      const before = tracksHistory
        ? this.captureHistoryState()
        : undefined
      try {
        const { changed: commandChanged, notice: rawNotice, treeMutated = false } = await this.perform(command)
        let notice = rawNotice
        let treeChanged = false
        if (!settingsOnlySkippingTreeRefreshAndPreparedRecovery) {
          if (commandChanged && treeMutated)
            await this.refresh()
          treeChanged = this.treeKeyOf(this.tree) !== this.lastPublishedTreeKey
        }
        if (tracksHistory && before) {
          const diff = diffHistoryState(before, this.captureHistoryState())
          if (diff) {
            const entry: HistoryEntry = {
              id: crypto.randomUUID(),
              label: notice?.message ?? getT().undoLabels.changesSaved(),
              createdAt: Date.now(),
              diff,
              ids: {},
            }
            if (this.pushHistory(entry)) {
              if (notice)
                notice = { ...notice, undoId: entry.id }
              await this.saveHistory().catch((error: unknown) => console.error('History save failed:', error))
            }
          }
        }
        if (command.type === 'factory.reset')
          await this.clearHistory()
        const changed = commandChanged || recoveryChanged || treeChanged
        if (commandChanged || recoveryChanged)
          await this.save()
        const snapshot = changed
          ? this.publish(sourceId)
          : this.emitSnapshot()
        return {
          snapshot,
          notice,
          changed,
        }
      }
      catch (error) {
        if (!settingsOnlySkippingTreeRefreshAndPreparedRecovery) {
          await this.refresh()
          if (tracksHistory && before) {
            const diff = diffHistoryState(before, this.captureHistoryState())
            if (diff) {
              const entry: HistoryEntry = {
                id: crypto.randomUUID(),
                label: getT().undoLabels.changesSaved(),
                createdAt: Date.now(),
                diff,
                ids: {},
              }
              if (this.pushHistory(entry))
                await this.saveHistory().catch(() => undefined)
            }
          }
          if (await this.recoverHistory())
            await this.saveHistory().catch(() => undefined)
        }
        this.publish(sourceId)
        throw error
      }
    })
  }

  private async perform(command: Command): Promise<PerformResult> {
    switch (command.type) {
      case 'bookmark.create': {
        this.destination(command.parentId)
        const appearance = checkedAppearance(command)
        const created = await this.bookmarks.create({
          parentId: command.parentId,
          title: this.title(command.title),
          url: command.url.trim(),
        })
        if (Object.keys(appearance).length > 0) {
          this.data.appearance[created.id] = {
            ...this.data.appearance[created.id],
            ...appearance,
          }
        }
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: getT().notices.bookmarkAdded(),
          },
        }
      }
      case 'folder.create': {
        this.destination(command.parentId)
        const appearance = checkedAppearance(command)
        const created = await this.bookmarks.create({
          parentId: command.parentId,
          title: this.title(command.title, { allowEmpty: true }),
        })
        if (Object.keys(appearance).length > 0) {
          this.data.appearance[created.id] = {
            ...this.data.appearance[created.id],
            ...appearance,
          }
        }
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: getT().notices.folderCreated(),
          },
        }
      }
      case 'node.update': {
        const node = this.editable(command.id)
        const after = {
          title: this.title(command.title, {
            allowEmpty: isFolder(node),
          }),
          url: node.url,
        }
        if (command.url !== undefined) {
          if (!isBookmark(node))
            throw new Error(getT().errors.foldersNoUrl())
          after.url = command.url.trim()
        }
        if (after.title === node.title && after.url === node.url)
          return { changed: false }
        await this.bookmarks.update(node.id, after)
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: getT().notices.changesSaved(),
          },
        }
      }
      case 'node.move': {
        const node = this.editable(command.id)
        this.checkMove(node, command.parentId)
        if (node.parentId === command.parentId) {
          if (command.index === undefined)
            return { changed: false }
          const siblings = this.node(command.parentId).children ?? []
          const currentIndex = siblings.findIndex(child => child.id === node.id)
          const targetIndex = Math.max(0, Math.min(command.index, siblings.length))
          if (currentIndex === targetIndex || currentIndex === targetIndex - 1)
            return { changed: false }
          await this.bookmarks.move(node.id, { parentId: command.parentId, index: targetIndex })
          return {
            changed: true,
            treeMutated: true,
            notice: {
              message: getT().notices.groupMoved(),
            },
          }
        }
        const groups = projectGroups(this.currentSnapshot())
        const source = groups.find(group => group.id === node.parentId)
        const target = groups.find(group => group.id === command.parentId)
        const position = source?.layout.find(item => item.i === node.id)
        await this.bookmarks.move(node.id, { parentId: command.parentId })
        if ((isBookmark(node) || isFolder(node)) && source && target && position) {
          const key = this.activeKey()
          this.data[key] = {
            ...this.data[key],
            [source.id]: source.layout.filter(item => item.i !== node.id),
            [target.id]: [
              ...target.layout,
              freePosition(target.layout, position, this.activeRows()),
            ],
          }
          this.mirrorMovedTileInInactiveView(node.id, source.id, target.id)
        }
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: isFolder(node)
              ? getT().notices.folderMoved()
              : getT().notices.bookmarkMoved(),
          },
        }
      }
      case 'node.remove': {
        const node = this.editable(command.id)
        if (flatten([node]).some(child => !canModify(child, this.tree)))
          throw new Error(getT().errors.managedItems())
        const ids = new Set(flatten([node]).map(child => child.id))
        const label = isFolder(node)
          ? getT().undoLabels.folderDeleted({ title: node.title })
          : getT().undoLabels.bookmarkDeleted({ title: node.title })
        await this.bookmarks.remove(node.id, isFolder(node))
        for (const id of ids) {
          delete this.data.appearance[id]
          delete this.data.groups[id]
          for (const def of this.viewDefs())
            delete this.data[def.layoutsKey][id]
        }
        this.removeFromAllViews(ids)
        return {
          changed: true,
          treeMutated: true,
          notice: { message: label },
        }
      }
      case 'group.rename': {
        const node = this.editable(command.id)
        if (!isFolder(node) || this.data.groups[node.id] !== true)
          throw new Error(getT().errors.groupMustBeFolder())
        if (typeof command.title !== 'string')
          throw new TypeError(getT().errors.giveName())
        const title = command.title.trim()
        if (title.length > 2048)
          throw new Error(getT().errors.nameTooLong())
        if (title === node.title)
          return { changed: false }
        await this.bookmarks.update(node.id, { title })
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: getT().notices.changesSaved(),
          },
        }
      }
      case 'group.set': {
        const node = this.node(command.id)
        if (!isFolder(node) || node.folderType !== undefined)
          throw new Error(getT().errors.groupMustBeFolder())
        const marked = command.marked === true
        if (marked && node.parentId !== undefined && this.data.groups[node.parentId] === true)
          throw new Error(getT().errors.groupInsideGroup())
        if ((this.data.groups[node.id] === true) === marked)
          return { changed: false }
        if (marked)
          this.data.groups[node.id] = true
        else
          delete this.data.groups[node.id]
        return {
          changed: true,
          notice: {
            message: marked
              ? getT().notices.groupCreated()
              : getT().notices.groupRemoved(),
          },
        }
      }
      case 'group.extract': {
        const node = this.editable(command.tileId)
        if (!isBookmark(node) && !isFolder(node))
          throw new Error(getT().errors.onlyTiles())
        const parent = this.destination(command.parentId)
        if (node.parentId === undefined)
          throw new Error(getT().errors.noLongerExists())
        const sourceId = node.parentId
        const siblings = parent.children ?? []
        const index = Math.max(0, Math.min(
          Number.isInteger(command.index)
            ? command.index
            : siblings.length,
          siblings.length,
        ))
        const created = await this.bookmarks.create({
          parentId: parent.id,
          title: '',
          index,
        })
        await this.bookmarks.move(node.id, { parentId: created.id })
        this.data.groups[created.id] = true
        for (const def of this.viewDefs()) {
          const map = this.data[def.layoutsKey]
          if (Object.hasOwn(map, sourceId))
            map[sourceId] = map[sourceId].filter(item => item.i !== node.id)
          const [w, h] = this.tileDimensions(node.id, def.rows)
          map[created.id] = [
            { i: node.id, x: 0, y: 0, w, h },
          ]
        }
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: getT().notices.groupCreated(),
          },
        }
      }
      case 'tile.appearance': {
        const node = this.node(command.id)
        if (!isBookmark(node) && !isFolder(node))
          throw new Error(getT().errors.onlyTiles())
        const patch: Appearance = {}
        if (command.patch.size !== undefined) {
          if (!(command.patch.size in SIZES))
            throw new Error(getT().errors.supportedSize())
          if (!allowsLargeSize(this.activeRows()) && command.patch.size === 'large')
            throw new Error(getT().errors.invalidTileSize())
          patch.size = command.patch.size
        }
        Object.assign(patch, checkedAppearance(command.patch))
        const parentId = node.parentId
        const existing = { ...this.data.appearance[node.id] }
        const changed = (patch.size !== undefined && patch.size !== existing.size)
          || (patch.colorIndex !== undefined && patch.colorIndex !== existing.colorIndex)
          || (patch.color !== undefined && patch.color !== existing.color)
        if (!changed)
          return { changed: false }
        this.data.appearance[node.id] = {
          ...existing,
          ...patch,
        }
        if (parentId !== undefined) {
          const children = (this.node(parentId).children ?? [])
            .filter(child => isLayoutable(child, this.data.groups, this.data.groups[parentId] === true))
          this.reconcileGroupInAllViews(parentId, children)
        }
        return { changed: true }
      }
      case 'layout.commit': {
        if (command.layouts == null || typeof command.layouts !== 'object')
          throw new Error(getT().errors.invalidGroupLayouts())
        const nodes = indexTree(this.tree)
        const rows = this.activeRows()
        const layouts: Record<string, Layout> = {}
        const ownership = new Map<string, string>()
        const moves: { node: BookmarkNode, destination: string }[] = []
        for (const [folderId, raw] of Object.entries(command.layouts)) {
          if (!isFolder(this.node(folderId)))
            throw new Error(getT().errors.groupMustBeFolder())
          const layout = validateLayout(raw, rows)
          for (const item of layout) {
            const node = nodes.get(item.i)
            if (!node || (!isBookmark(node) && !isFolder(node)))
              throw new Error(getT().errors.tileChanged())
            if (ownership.has(node.id))
              throw new Error(getT().errors.tileTwoGroups())
            ownership.set(node.id, folderId)
            if (node.parentId !== folderId) {
              this.editable(node.id)
              this.checkMove(node, folderId)
              moves.push({ node, destination: folderId })
            }
          }
          layouts[folderId] = layout
        }
        if (moves.length > 1)
          throw new Error(getT().errors.moveOneAtATime())
        if (moves.length > 0) {
          const { node, destination } = moves[0]
          await this.bookmarks.move(node.id, { parentId: destination })
        }
        const layoutsChanged = moves.length > 0
          || Object.entries(layouts).some(([folderId, layout]) => !sameLayout(layout, this.data[this.activeKey()][folderId]))
        Object.assign(this.data[this.activeKey()], layouts)
        if (moves.length === 1) {
          const { node, destination } = moves[0]
          this.mirrorDraggedTileInInactiveView(node.id, destination)
        }
        return moves.length > 0
          ? {
              changed: true,
              treeMutated: true,
              notice: {
                message: isFolder(moves[0].node)
                  ? getT().notices.folderMovedNewGroup()
                  : getT().notices.bookmarkMovedNewFolder(),
              },
            }
          : { changed: layoutsChanged }
      }
      case 'settings.update': {
        const patch = command.patch
        validateSettingsPatch(patch)
        const next: Settings = {
          ...this.data.settings,
          ...patch,
        }
        const changed = !sameJson(next, this.data.settings)
        this.data.settings = next
        if (patch.language !== undefined)
          applyLocale(this.data.settings.language, { persist: false })
        return { changed }
      }
      case 'layout.reset': {
        if (!this.viewDefs().some(def => Object.keys(this.data[def.layoutsKey]).length > 0))
          return { changed: false }
        this.data.layouts = {}
        this.data.dockLayouts = {}
        return {
          changed: true,
          notice: {
            message: getT().notices.layoutsReset(),
          },
        }
      }
      case 'factory.reset': {
        this.data = emptyData(this.settings)
        applyLocale(this.data.settings.language, { persist: false })
        return {
          changed: true,
          notice: {
            message: getT().notices.factoryResetDone(),
          },
        }
      }
      case 'undo': return { changed: true, treeMutated: true, notice: await this.undoEntry(command.id) }
      case 'redo': return { changed: true, treeMutated: true, notice: await this.redoEntry(command.id) }
      default: throw new Error(getT().errors.unknownCommand())
    }
  }
}
