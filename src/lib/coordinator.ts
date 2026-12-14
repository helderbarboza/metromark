import type {
  AppData,
  Appearance,
  BookmarkNode,
  BookmarkPort,
  Command,
  CommandResult,
  DeletedBackup,
  Layout,
  Notice,
  PersistencePort,
  Settings,
  Snapshot,
  UndoRecord,
} from '$lib/types'
import { normalizeImageBackgroundSettings, validateBackgroundUrl } from '$lib/background-image'
import { APPEARANCE_DEFAULTS, BackgroundFitSchema, BackgroundModeSchema, DensitySchema, GridViewSchema, LanguageSettingSchema, PlaybackRateSchema, PlaylistOrderSchema, ShaderQualitySchema } from '$lib/config'
import { isLayoutable } from '$lib/folder-preview'
import { allowsLargeSize, effectiveTileSize, freePosition, GRID_VIEW_IDS, gridViewDef, reconcileLayout, SIZES, validateLayout } from '$lib/layout'
import { applyLocale, getT } from '$lib/locale'
import { canAddTo, canModify, flatten, indexTree, isBookmark, isFolder, projectGroups } from '$lib/tree'
import { parseYouTubeBackgroundTarget } from '$lib/youtube'
import * as v from 'valibot'

export const UNDO_TTL = 30_000

export function emptyData(settings: Settings): AppData {
  return {
    schema: 1,
    appearance: {},
    layouts: {},
    dockLayouts: {},
    settings: { ...settings },
    undos: [],
  }
}

interface PerformResult {
  changed: boolean
  notice?: Notice
  /** True when the command mutated native bookmarks, so execute must re-read the tree. */
  treeMutated?: boolean
}

/** Deep equality for plain JSON values (settings). Key order follows construction. */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Field-wise layout equality (key order in stored items is not significant). */
function sameLayout(a: Layout | undefined, b: Layout | undefined): boolean {
  if (!a || !b)
    return a === b
  return a.length === b.length
    && a.every((item, index) => {
      const other = b[index]
      return item.i === other.i && item.x === other.x && item.y === other.y && item.w === other.w && item.h === other.h
    })
}

/** True when a stored layout item fits the given row count. */
function fitsRows(item: { y: number, h: number }, rows: number): boolean {
  return item.y >= 0 && item.y + item.h <= rows
}

/** True for a strict `#rrggbb` color. No trimming, no other CSS formats. */
function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value)
}

/** True for `#rrggbb`, or the empty string that clears a custom color. */
function isHexColorOrEmpty(value: string): boolean {
  return value === '' || isHexColor(value)
}

/** Validate a theme swatch index. Custom colors stay outside this range. */
function checkedColorIndex(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 7)
    throw new Error(getT().errors.colorIndexRange())
  return value
}

/** Validate a custom hex color. An empty string clears the custom color. */
function checkedColor(value: string): string {
  if (!isHexColorOrEmpty(value))
    throw new Error(getT().errors.hexColor())
  return value
}

type ColorAppearance = Pick<Appearance, 'colorIndex' | 'color'>

/** Validate the color fields of an appearance patch. Omitted fields stay omitted. */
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

/** True for a finite number in the unit interval. */
function isUnitInterval(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

/** True for a finite parallax zoom factor in the accepted range. */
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
  if (value !== undefined && !isHexColorOrEmpty(value))
    throw new Error(getT().errors.hexColor())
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
  checkedOptionalBoolean(patch.reducedMotion, getT().errors.invalidMotionSetting())
  if (patch.language !== undefined && !v.is(LanguageSettingSchema, patch.language))
    throw new Error(getT().errors.invalidLanguage())
  if (patch.backgroundMode !== undefined
    && !v.is(BackgroundModeSchema, patch.backgroundMode)) {
    throw new Error(getT().errors.invalidBackgroundMode())
  }
  if (patch.background !== undefined)
    validateBackgroundPatch(patch.background)
}

/** A single writer for bookmark commands and extension metadata. No UI or DOM dependency. */
interface EmittedSnapshot {
  snapshot: Snapshot
  treeKey: string
  appearanceKey: string
  layoutsKey: string
  settingsKey: string
  undosKey: string
}

export class BookmarkCoordinator {
  private data: AppData
  private tree: BookmarkNode[] = []
  // Random epoch so a restarted coordinator never reuses a version a live tab already applied.
  private revision = crypto.getRandomValues(new Uint32Array(1))[0]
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
    // Registration is synchronous, before the first asynchronous read.
    this.unsubscribe = bookmarks.onChange(() => {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => {
        void this.exclusive(async () => {
          if (this.disposed)
            return
          await this.refresh()
          const recovered = this.recoverPrepared()
          if (recovered)
            await this.save()
          // Own mutations re-read identical here and publish nothing; genuine
          // external changes always differ from the last published tree.
          if (recovered || this.treeKeyOf(this.tree) !== this.lastPublishedTreeKey)
            this.publish()
        }).catch((error: unknown) => console.error('Bookmark refresh failed:', error))
      }, 25)
    })
    this.ready = this.exclusive(async () => {
      const stored = await persistence.read()
      if (stored?.schema === 1) {
        this.data = {
          ...emptyData(this.settings),
          ...stored,
          settings: normalizeImageBackgroundSettings({
            ...this.settings,
            ...stored.settings,
          }),
        }
      }
      await this.refresh()
      applyLocale(this.data.settings.language, { persist: false })
      if (this.recoverPrepared())
        await this.save()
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
  }

  private treeKeyOf(tree: BookmarkNode[]): string {
    return JSON.stringify(tree)
  }

  /**
   * Build the snapshot handed to clients. Bumps `revision` only when the
   * emitted content differs from the previous emission, and reuses the
   * previous part objects (tree, appearance, layouts, settings, undos)
   * whose content is unchanged, so clients can memoize on references.
   */
  private emitSnapshot(): Snapshot {
    const next = this.currentSnapshot()
    const keys = {
      treeKey: JSON.stringify(next.tree),
      appearanceKey: JSON.stringify(next.appearance),
      layoutsKey: JSON.stringify(next.layouts),
      settingsKey: JSON.stringify(next.settings),
      undosKey: JSON.stringify(next.undos),
    }
    const previous = this.emitted
    if (
      previous
      && keys.treeKey === previous.treeKey
      && keys.appearanceKey === previous.appearanceKey
      && keys.layoutsKey === previous.layoutsKey
      && keys.settingsKey === previous.settingsKey
      && keys.undosKey === previous.undosKey
    ) {
      return previous.snapshot
    }
    if (previous)
      this.revision++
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
      settings: previous && keys.settingsKey === previous.settingsKey
        ? previous.snapshot.settings
        : next.settings,
      undos: previous && keys.undosKey === previous.undosKey
        ? previous.snapshot.undos
        : next.undos,
      revision: this.revision,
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

  private title(value: string): string {
    if (typeof value !== 'string' || !value.trim())
      throw new Error(getT().errors.giveName())
    if (value.length > 2048)
      throw new Error(getT().errors.nameTooLong())
    return value.trim()
  }

  private checkMove(node: BookmarkNode, parentId: string) {
    this.destination(parentId)
    if (flatten([node]).some(child => child.id === parentId))
      throw new Error(getT().errors.cannotMoveIntoSelf())
  }

  /** All registered grid views, in definition order. */
  private viewDefs() {
    return GRID_VIEW_IDS.map(gridViewDef)
  }

  /** Defs of every view other than the active one. */
  private otherDefs() {
    return this.viewDefs().filter(def => def.id !== gridViewDef(this.data.settings.gridView).id)
  }

  /** The def of the active view. */
  private activeDef() {
    return gridViewDef(this.data.settings.gridView)
  }

  /** Which layouts map the active view uses. */
  private activeKey(): 'layouts' | 'dockLayouts' {
    return this.activeDef().layoutsKey
  }

  private activeRows(): number {
    return this.activeDef().rows
  }

  /** Map used by the other view; kept in sync by the move/commit paths. */
  private inactiveKey(): 'layouts' | 'dockLayouts' {
    return this.otherDefs()[0]?.layoutsKey ?? 'dockLayouts'
  }

  private inactiveRows(): number {
    return this.otherDefs()[0]?.rows ?? this.activeRows()
  }

  /** Saved tile dimensions for the given rows, falling back to the default size. */
  private tileDimensions(id: string, rows: number): [number, number] {
    return SIZES[effectiveTileSize(this.data.appearance[id]?.size ?? APPEARANCE_DEFAULTS.size, rows)]
  }

  /** Drop the given tiles from every group of every view's layout map. */
  private removeFromAllViews(ids: ReadonlySet<string>): void {
    for (const def of this.viewDefs()) {
      const map = { ...this.data[def.layoutsKey] }
      for (const [groupId, layout] of Object.entries(map))
        map[groupId] = layout.filter(item => !ids.has(item.i))
      this.data[def.layoutsKey] = map
    }
  }

  /** Reconcile one group's layout in every view after its tiles changed size. */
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

  /**
   * Mirror a Move-to-folder relocation into the inactive view. The moved tile
   * drops out of the old group and lands at the next free slot in the new one;
   * other groups keep their entries and self-heal on projection.
   */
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

  /**
   * Mirror a drag relocation into the inactive view: remove the tile from
   * every group there, then drop it at the destination's next free slot. Its
   * active-view coordinates cannot be reused in the other view.
   */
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

  /** Remap restored folder ids in both view maps. Legacy records without a Dock map restore as empty. */
  private remapRestoredIds(
    map: Record<string, string>,
    layouts: Record<string, Layout>,
    dockLayouts: Record<string, Layout> | undefined,
  ): void {
    for (const def of this.viewDefs()) {
      const backupMap = def.layoutsKey === 'layouts'
        ? layouts
        : dockLayouts
      for (const [oldId, layout] of Object.entries(backupMap ?? {})) {
        if (map[oldId]) {
          this.data[def.layoutsKey][map[oldId]] = layout.filter(item => map[item.i]).map(item => ({ ...item, i: map[item.i] }))
        }
      }
    }
  }

  /**
   * Put a restored tile back at its backed-up position in every view where
   * the position fits that view's rows. A stale-view position that does not
   * fit leaves the map unchanged; reconcileLayout re-places it on next read.
   */
  private restorePositionAcrossViews(position: Layout[number], newId: string, target: string): void {
    for (const def of this.viewDefs()) {
      const key = def.layoutsKey
      const rest = (this.data[key][target] ?? []).filter(item => item.i !== newId)
      this.data[key] = fitsRows(position, def.rows)
        ? {
            ...this.data[key],
            [target]: [
              ...rest,
              { ...position, i: newId },
            ],
          }
        : { ...this.data[key], [target]: rest }
    }
  }

  private currentSnapshot(): Snapshot {
    const ids = indexTree(this.tree)
    return structuredClone({
      tree: this.tree,
      appearance: this.data.appearance,
      layouts: this.data[this.activeKey()],
      settings: this.data.settings,
      revision: this.revision,
      mode: this.mode,
      undos: this.data.undos.filter(undo => undo.phase === 'committed' && undo.expiresAt > Date.now()).map(undo => ({
        id: undo.id,
        label: undo.label,
        expiresAt: undo.expiresAt,
        needsDestination: undo.payload.kind === 'delete' && !ids.has(undo.payload.backup.parentId),
      })),
    })
  }

  async snapshot(): Promise<Snapshot> {
    return this.exclusive(async () => {
      await this.refresh()
      if (this.recoverPrepared())
        await this.save()
      return this.emitSnapshot()
    })
  }

  private recoverPrepared(): boolean {
    const nodes = indexTree(this.tree)
    const now = Date.now()
    let changed = false
    const kept: UndoRecord[] = []
    for (const undo of this.data.undos) {
      if (undo.expiresAt <= now) {
        changed = true
        continue
      }
      if (undo.phase !== 'prepared') {
        kept.push(undo)
        continue
      }
      const payload = undo.payload
      let committed = false
      if (payload.kind === 'delete')
        committed = !nodes.has(payload.backup.node.id)
      if (payload.kind === 'move')
        committed = nodes.get(payload.nodeId)?.parentId === payload.expectedParent
      if (payload.kind === 'update') {
        const node = nodes.get(payload.nodeId)
        committed = node?.title === payload.after.title && node?.url === payload.after.url
      }
      changed = true
      if (committed) {
        undo.phase = 'committed'
        kept.push(undo)
      }
    }
    this.data.undos = kept
    return changed
  }

  private async prepareUndo(label: string, payload: UndoRecord['payload']) {
    const undo: UndoRecord = {
      id: crypto.randomUUID(),
      label,
      payload,
      phase: 'prepared',
      expiresAt: Date.now() + UNDO_TTL,
    }
    this.data.undos = this.data.undos.filter(record => record.expiresAt > Date.now()).slice(-19)
    this.data.undos.push(undo)
    // The destructive API call is not allowed to proceed if this write fails.
    try {
      await this.save()
    }
    catch (error) {
      this.data.undos = this.data.undos.filter(record => record.id !== undo.id)
      throw error
    }
    return undo
  }

  private commitUndo(undo: UndoRecord) {
    undo.phase = 'committed'
    undo.expiresAt = Date.now() + UNDO_TTL
  }

  async execute(command: Command, sourceId?: string): Promise<CommandResult> {
    return this.exclusive(async () => {
      if (typeof command?.type !== 'string')
        throw new TypeError(getT().errors.invalidCommand())
      // Settings changes never touch the bookmark tree. Skip the tree reads so
      // high-frequency updates (slider drags) stay cheap. Exception: settings
      // commands prune expired Undo records only (see settings.update in
      // perform); prepared-phase recovery needs a fresh tree and stays with
      // tree-touching commands, snapshot(), and external-change refresh.
      const settingsOnly = command.type === 'settings.update'
      let recoveryChanged = false
      if (!settingsOnly) {
        await this.refresh()
        recoveryChanged = this.recoverPrepared()
      }
      try {
        const { changed: commandChanged, notice, treeMutated = false } = await this.perform(command)
        let treeChanged = false
        if (!settingsOnly) {
          if (commandChanged && treeMutated)
            await this.refresh()
          treeChanged = this.treeKeyOf(this.tree) !== this.lastPublishedTreeKey
        }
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
        if (!settingsOnly) {
          await this.refresh()
          if (this.recoverPrepared())
            await this.save().catch(() => undefined)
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
          // Unsafe schemes stay in the tree; launch-url.ts guards every opening path.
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
          title: this.title(command.title),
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
          title: this.title(command.title),
          url: node.url,
        }
        if (command.url !== undefined) {
          if (!isBookmark(node))
            throw new Error(getT().errors.foldersNoUrl())
          // Unsafe schemes stay in the tree; launch-url.ts guards every opening path.
          after.url = command.url.trim()
        }
        if (after.title === node.title && after.url === node.url)
          return { changed: false }
        const undo = await this.prepareUndo(getT().undoLabels.changesSaved(), {
          kind: 'update',
          nodeId: node.id,
          before: { title: node.title, url: node.url },
          after,
        })
        await this.bookmarks.update(node.id, after)
        this.commitUndo(undo)
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: getT().notices.changesSaved(),
            undoId: undo.id,
          },
        }
      }
      case 'node.move': {
        const node = this.editable(command.id)
        this.checkMove(node, command.parentId)
        if (node.parentId === command.parentId)
          return { changed: false }
        const groups = projectGroups(this.currentSnapshot())
        const source = groups.find(group => group.id === node.parentId)
        const target = groups.find(group => group.id === command.parentId)
        const position = source?.layout.find(item => item.i === node.id)
        const undo = await this.prepareUndo(isFolder(node)
          ? getT().undoLabels.folderMoved()
          : getT().undoLabels.bookmarkMoved(), {
          kind: 'move',
          nodeId: node.id,
          oldParent: node.parentId!,
          oldIndex: node.index ?? 0,
          expectedParent: command.parentId,
          position,
        })
        await this.bookmarks.move(node.id, { parentId: command.parentId })
        // Folder tiles keep their size and position through a Move-to-folder
        // as part of the same layout sync.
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
        this.commitUndo(undo)
        return {
          changed: true,
          treeMutated: true,
          notice: {
            message: isFolder(node)
              ? getT().notices.folderMoved()
              : getT().notices.bookmarkMoved(),
            undoId: undo.id,
          },
        }
      }
      case 'node.remove': {
        const node = this.editable(command.id)
        if (flatten([node]).some(child => !canModify(child, this.tree)))
          throw new Error(getT().errors.managedItems())
        const ids = new Set(flatten([node]).map(child => child.id))
        const siblings = this.node(node.parentId!).children ?? []
        const index = siblings.findIndex(sibling => sibling.id === node.id)
        const groups = projectGroups(this.currentSnapshot())
        const backup: DeletedBackup = {
          node: structuredClone(node),
          parentId: node.parentId!,
          index: Math.max(0, index),
          precedingId: siblings[index - 1]?.id,
          followingId: siblings[index + 1]?.id,
          appearance: Object.fromEntries(Object.entries(this.data.appearance).filter(([id]) => ids.has(id))),
          layouts: Object.fromEntries(Object.entries(this.data.layouts).filter(([id]) => ids.has(id))),
          dockLayouts: Object.fromEntries(Object.entries(this.data.dockLayouts).filter(([id]) => ids.has(id))),
          position: groups.find(group => group.id === node.parentId)?.layout.find(item => item.i === node.id),
        }
        const label = isFolder(node)
          ? getT().undoLabels.folderDeleted({ title: node.title })
          : getT().undoLabels.bookmarkDeleted({ title: node.title })
        const undo = await this.prepareUndo(label, { kind: 'delete', backup })
        await this.bookmarks.remove(node.id, isFolder(node))
        for (const id of ids) {
          delete this.data.appearance[id]
          for (const def of this.viewDefs())
            delete this.data[def.layoutsKey][id]
        }
        this.removeFromAllViews(ids)
        this.commitUndo(undo)
        return {
          changed: true,
          treeMutated: true,
          notice: { message: label, undoId: undo.id },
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
          const children = (this.node(parentId).children ?? []).filter(isLayoutable)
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
        let undo: UndoRecord | undefined
        if (moves.length > 0) {
          const { node, destination } = moves[0]
          const folder = isFolder(node)
          const position = projectGroups(this.currentSnapshot()).find(group => group.id === node.parentId)?.layout.find(item => item.i === node.id)
          undo = await this.prepareUndo(folder
            ? getT().undoLabels.folderMoved()
            : getT().undoLabels.bookmarkMoved(), {
            kind: 'move',
            nodeId: node.id,
            oldParent: node.parentId!,
            oldIndex: node.index ?? 0,
            expectedParent: destination,
            position,
          })
          await this.bookmarks.move(node.id, { parentId: destination })
          this.commitUndo(undo)
        }
        const layoutsChanged = moves.length > 0
          || Object.entries(layouts).some(([folderId, layout]) => !sameLayout(layout, this.data[this.activeKey()][folderId]))
        Object.assign(this.data[this.activeKey()], layouts)
        if (moves.length === 1) {
          const { node, destination } = moves[0]
          this.mirrorDraggedTileInInactiveView(node.id, destination)
        }
        return undo
          ? {
              changed: true,
              treeMutated: true,
              notice: {
                message: isFolder(moves[0].node)
                  ? getT().notices.folderMovedNewGroup()
                  : getT().notices.bookmarkMovedNewFolder(),
                undoId: undo.id,
              },
            }
          : { changed: layoutsChanged }
      }
      case 'settings.update': {
        const patch = command.patch
        validateSettingsPatch(patch)
        // Settings commands skip the tree refresh (see execute), so full
        // prepared-phase recovery is out of reach here. Expiry pruning is
        // time-only and safe on cached data.
        const now = Date.now()
        const undoCount = this.data.undos.length
        this.data.undos = this.data.undos.filter(undo => undo.expiresAt > now)
        const pruned = this.data.undos.length !== undoCount
        const next: Settings = {
          ...this.data.settings,
          ...patch,
        }
        const changed = pruned || !sameJson(next, this.data.settings)
        this.data.settings = next
        if (patch.language !== undefined)
          applyLocale(this.data.settings.language, { persist: false })
        return { changed }
      }
      case 'layout.reset': {
        if (!this.viewDefs().some(def => Object.keys(this.data[def.layoutsKey]).length > 0))
          return { changed: false }
        const undo: UndoRecord = {
          id: crypto.randomUUID(),
          label: getT().undoLabels.layoutsReset(),
          phase: 'committed',
          expiresAt: Date.now() + UNDO_TTL,
          payload: {
            kind: 'layouts',
            before: structuredClone(this.data.layouts),
            beforeDock: structuredClone(this.data.dockLayouts),
          },
        }
        this.data.undos.push(undo)
        this.data.layouts = {}
        this.data.dockLayouts = {}
        return {
          changed: true,
          notice: {
            message: getT().notices.layoutsReset(),
            undoId: undo.id,
          },
        }
      }
      case 'factory.reset': {
        // Restore MetroMark presentation data only. Native bookmarks stay untouched.
        this.data = emptyData(this.settings)
        applyLocale(this.data.settings.language, { persist: false })
        return {
          changed: true,
          notice: {
            message: getT().notices.factoryResetDone(),
          },
        }
      }
      case 'undo': return { changed: true, treeMutated: true, notice: await this.undo(command.id, command.parentId) }
      default: throw new Error(getT().errors.unknownCommand())
    }
  }

  private async undo(id: string, destination?: string): Promise<Notice> {
    const undo = this.data.undos.find(record => record.id === id && record.phase === 'committed' && record.expiresAt > Date.now())
    if (!undo)
      throw new Error(getT().errors.undoExpired())
    const payload = undo.payload
    if (payload.kind === 'delete') {
      const target = destination ?? payload.destination ?? payload.backup.parentId
      this.destination(target)
      if (indexTree(this.tree).has(payload.backup.node.id) && !payload.restored) {
        this.data.undos = this.data.undos.filter(record => record.id !== id)
        return {
          message: getT().errors.alreadyRestored(),
        }
      }
      if (payload.destination != null && payload.destination !== target && Object.keys(payload.restored ?? {}).length) {
        throw new Error(getT().errors.partialRestore())
      }
      payload.destination = target
      payload.restored ??= {}
      await this.save()
      const children = this.node(target).children ?? []
      let index = children.findIndex(node => node.id === payload.backup.followingId)
      if (index < 0) {
        const preceding = children.findIndex(node => node.id === payload.backup.precedingId)
        index = preceding >= 0
          ? preceding + 1
          : Math.min(payload.backup.index, children.length)
      }
      const restore = async (old: BookmarkNode, parentId: string, siblingIndex: number) => {
        const known = payload.restored![old.id]
        let newId = known
        if (!known || !indexTree(await this.bookmarks.getTree()).has(known)) {
          const created = await this.bookmarks.create({
            parentId,
            index: siblingIndex,
            ...(old.type === 'separator'
              ? { type: 'separator' as const }
              : { title: old.title }),
            ...(old.url !== undefined
              ? { url: old.url }
              : {}),
          })
          newId = created.id
          payload.restored![old.id] = newId
          // Persist progress so a partial restore can be retried without duplicating siblings.
          await this.save()
        }
        for (const [childIndex, child] of (old.children ?? []).entries()) await restore(child, newId, childIndex)
      }
      await restore(payload.backup.node, target, index)
      const map = payload.restored
      for (const [oldId, appearance] of Object.entries(payload.backup.appearance)) {
        if (map[oldId])
          this.data.appearance[map[oldId]] = appearance
      }
      this.remapRestoredIds(map, payload.backup.layouts, payload.backup.dockLayouts)
      if (payload.backup.position) {
        const newId = map[payload.backup.node.id]
        if (newId)
          this.restorePositionAcrossViews(payload.backup.position, newId, target)
      }
    }
    else if (payload.kind === 'move') {
      const node = this.editable(payload.nodeId)
      if (node.parentId !== payload.expectedParent)
        throw new Error(getT().errors.movedAgain())
      this.checkMove(node, payload.oldParent)
      const length = this.node(payload.oldParent).children?.length ?? 0
      await this.bookmarks.move(node.id, {
        parentId: payload.oldParent,
        index: Math.min(payload.oldIndex, length),
      })
      this.removeFromAllViews(new Set([node.id]))
      if (payload.position) {
        for (const def of this.viewDefs()) {
          const key = def.layoutsKey
          const rows = def.rows
          const rest = this.data[key][payload.oldParent] ?? []
          if (fitsRows(payload.position, rows)) {
            this.data[key] = {
              ...this.data[key],
              [payload.oldParent]: [...rest, payload.position],
            }
          }
        }
      }
    }
    else if (payload.kind === 'update') {
      const node = this.editable(payload.nodeId)
      if (node.title !== payload.after.title || node.url !== payload.after.url)
        throw new Error(getT().errors.editedAgain())
      await this.bookmarks.update(node.id, payload.before)
    }
    else {
      if (this.viewDefs().some(def => Object.keys(this.data[def.layoutsKey]).length))
        throw new Error(getT().errors.rearrangedSinceReset())
      this.data.layouts = payload.before
      this.data.dockLayouts = payload.beforeDock ?? {}
    }
    this.data.undos = this.data.undos.filter(record => record.id !== id)
    return {
      message: getT().notices.restored(),
    }
  }
}
