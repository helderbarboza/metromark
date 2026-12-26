<script lang='ts'>
  import type { DialogSpec } from '$lib/components/organisms/editor/dialog-spec'
  import type { Settings } from '$lib/config'
  import type { TrailSegment } from '$lib/group-sequence'
  import type {
    Client,
    Command,
    GroupView,
    Notice,
    Snapshot,
    TileSize,
  } from '$lib/types'
  import LL, { locale } from '$i18n/i18n-svelte'
  import { isMediaKey } from '$lib/background-image'
  import ContextMenuHeading from '$lib/components/molecules/ContextMenuHeading.svelte'
  import FolderBreadcrumb from '$lib/components/molecules/FolderBreadcrumb.svelte'
  import MenuItems from '$lib/components/molecules/MenuItems.svelte'
  import TileSizeGrid from '$lib/components/molecules/TileSizeGrid.svelte'
  import WorkspaceFooter from '$lib/components/molecules/WorkspaceFooter.svelte'
  import Board from '$lib/components/organisms/Board.svelte'
  import Editor from '$lib/components/organisms/Editor.svelte'
  import MetroAppBar from '$lib/components/organisms/MetroAppBar.svelte'
  import PageBackground from '$lib/components/organisms/PageBackground.svelte'
  import SettingsDrawer from '$lib/components/organisms/SettingsDrawer.svelte'
  import ThemeSync from '$lib/components/ThemeSync.svelte'
  import * as ContextMenu from '$lib/components/ui/context-menu'
  import { Toaster } from '$lib/components/ui/sonner'
  import * as Tooltip from '$lib/components/ui/tooltip'
  import { BACKGROUND_DEFAULTS, SETTINGS_DEFAULTS } from '$lib/config'
  import {
    boardSequence,
    firstContainer,
    folderCrumbs,
    groupSequence,
    plainAncestorOf,
    plainChildFolders,
    resolveStartFolder,
  } from '$lib/group-sequence'
  import { toggleSelection } from '$lib/interaction'
  import { KeyboardNav } from '$lib/keyboard-nav'
  import { loadLastLocation, resetLastLocation, saveLastLocation } from '$lib/last-location'
  import { GAP, rowsForGridView, tileSizesForView } from '$lib/layout'
  import { LayoutStager } from '$lib/layout-stager.svelte'
  import { applyLocale, provisionalLanguageSetting } from '$lib/locale'
  import { sweepBackgroundMedia } from '$lib/media-store'
  import { focusFirstMenuItem } from '$lib/menu-focus'
  import {
    buildAppBarMenuItems,
    buildBoardMenuItems,
    buildGroupMenuItems,
    buildTileMenuItems,
  } from '$lib/menus'
  import { prefersReducedMotion } from '$lib/reduced-motion'
  import { rootLabel } from '$lib/root-label'
  import { SettingsDebouncer } from '$lib/settings-debounce'
  import { SmoothScroller } from '$lib/smooth-scroll.svelte'
  import { loadCachedSnapshot, saveCachedSnapshot } from '$lib/snapshot-cache'
  import { setSnapshot } from '$lib/snapshot-context'
  import { resetThemePreferences } from '$lib/theme-picker'
  import {
    canAddTo,
    flatten,
    indexTree,
    isBookmark,
    isFolder,
    projectGroups,
  } from '$lib/tree'
  import { searchGroups } from '$lib/visible-groups'
  import { setWorkspace } from '$lib/workspace-context'
  import { onMount, tick } from 'svelte'
  import { toast } from 'svelte-sonner'
  import { fly } from 'svelte/transition'

  applyLocale(provisionalLanguageSetting(), { persist: false })

  const { client, hideDemoBadge = false }: { client: Client, hideDemoBadge?: boolean } = $props()
  const loadSeed = () => loadCachedSnapshot(client.mode)
  const seededSnapshot = loadSeed()
  let snapshot = $state.raw<Snapshot | null>(seededSnapshot ?? null)
  let snapshotFresh = $state(false)
  let earlySettings = $state.raw<Settings | undefined>(undefined)
  let sweptMedia = false
  let loadError = $state('')
  let query = $state('')
  const savedLocation = loadLastLocation()
  let currentFolderId = $state(savedLocation)
  let startResolved = $state(false)
  let cacheTimer: ReturnType<typeof setTimeout> | undefined

  function queueSnapshotCache(value: Snapshot) {
    clearTimeout(cacheTimer)
    cacheTimer = setTimeout(saveCachedSnapshot, 250, value)
  }

  function resolvePlacement(value: Snapshot) {
    if (!startResolved) {
      startResolved = true
      currentFolderId = resolveStartFolder(value.tree, value.groups, savedLocation)
    }
    const current = currentFolderId
      ? indexTree(value.tree).get(currentFolderId)
      : undefined
    const valid = current
      && isFolder(current)
      && (current.folderType !== undefined || current.parentId !== undefined)
    if (!valid) {
      currentFolderId = firstContainer(value.tree)
    }
    else if (value.groups[current.id] === true) {
      currentFolderId = plainAncestorOf(value.tree, value.groups, current.id)
        ?? firstContainer(value.tree)
    }
    saveLastLocation(currentFolderId)
  }

  if (seededSnapshot) {
    applyLocale(seededSnapshot.settings.language, { persist: false })
    resolvePlacement(seededSnapshot)
  }
  let dragging = $state(false)
  let selectedId = $state<string | null>(null)
  let selectionOrigin = $state<HTMLElement | null>(null)
  let focusRequest = $state(0)
  let busy = $state(false)
  let viewportHeight = $state(800)
  let scroller = $state<HTMLElement | null>(null)
  let searchInput = $state<HTMLInputElement | null>(null)
  const layoutStager = new LayoutStager(execute)
  let gestureTimer: ReturnType<typeof setTimeout> | undefined
  let dialog = $state<DialogSpec | null>(null)
  let menuTarget = $state<{
    target: 'tile' | 'group' | 'board'
    id: string
  } | null>(null)
  let menuOpen = $state(false)
  let menuOrigin: HTMLElement | null = null
  let menuContentEl = $state<HTMLDivElement | null>(null)
  const smoothScroll = new SmoothScroller({
    getScroller: () => scroller,
    isReducedMotion: () => prefersReducedMotion.current,
    isMenuOpen: () => menuOpen,
    closeMenu: () => {
      menuOpen = false
    },
  })
  const activeLocale = $derived($locale)
  let groupsCache: {
    tree: Snapshot['tree']
    appearance: Snapshot['appearance']
    layouts: Snapshot['layouts']
    marks: Snapshot['groups']
    gridView: Snapshot['settings']['gridView']
    locale: string
    groups: GroupView[]
  } | undefined
  const groups = $derived.by(() => {
    if (!snapshot)
      return []
    const gridView = snapshot.settings.gridView
    if (
      groupsCache
      && groupsCache.tree === snapshot.tree
      && groupsCache.appearance === snapshot.appearance
      && groupsCache.layouts === snapshot.layouts
      && groupsCache.marks === snapshot.groups
      && groupsCache.gridView === gridView
      && groupsCache.locale === activeLocale
    ) {
      return groupsCache.groups
    }
    const projected = projectGroups(snapshot)
    groupsCache = {
      tree: snapshot.tree,
      appearance: snapshot.appearance,
      layouts: snapshot.layouts,
      marks: snapshot.groups,
      gridView,
      locale: activeLocale,
      groups: projected,
    }
    return projected
  })
  const allTiles = $derived(
    Object.fromEntries(groups.flatMap(group => Object.entries(group.tiles))),
  )
  const selectedTile = $derived(selectedId ? allTiles[selectedId] : undefined)
  const contextTile = $derived(
    menuTarget?.target === 'tile'
      ? allTiles[menuTarget.id]
      : undefined,
  )
  const nodes = $derived(indexTree(snapshot?.tree ?? []))
  const roots = $derived(
    (snapshot?.tree ?? [])
      .flatMap(root => root.children ?? [])
      .filter(node => !isBookmark(node) && node.type !== 'separator'),
  )
  const currentGroup = $derived(
    groups.find(group => group.id === currentFolderId),
  )
  const sequence = $derived(
    groupSequence(currentGroup, snapshot?.tree ?? [], groups),
  )
  const breadcrumbs = $derived(
    snapshot
      ? folderCrumbs(snapshot.tree, currentFolderId)
      : [],
  )
  const parentFolderId = $derived.by(() => {
    const current = nodes.get(currentFolderId)
    if (!snapshot || !current || current.folderType)
      return undefined
    return plainAncestorOf(snapshot.tree, snapshot.groups, currentFolderId)
  })
  const trail = $derived.by((): TrailSegment[] => {
    void $locale
    if (!snapshot || !roots.length)
      return []
    const marks = snapshot.groups
    const currentRootId = currentGroup?.rootId ?? roots[0]?.id ?? ''
    const container = nodes.get(currentRootId)
    const segments: TrailSegment[] = [
      {
        id: '__root__',
        title: $LL.roots.allBookmarks(),
        navigable: false,
        options: roots.map(root => ({
          id: root.id,
          title: rootLabel(root),
        })),
      },
    ]
    if (container) {
      segments.push({
        id: container.id,
        title: rootLabel(container),
        navigable: currentFolderId !== container.id,
        options: plainChildFolders(groups.find(group => group.id === container.id)),
      })
    }
    for (const crumb of breadcrumbs) {
      segments.push({
        id: crumb.id,
        title: crumb.title || $LL.app.untitledFolder(),
        navigable: currentFolderId !== crumb.id && marks[crumb.id] !== true,
        options: plainChildFolders(groups.find(group => group.id === crumb.id)),
      })
    }
    return segments
  })
  const keyboardNav = new KeyboardNav({
    isMenuOpen: () => menuOpen,
    getDialog: () => dialog,
    closeDialog: () => {
      dialog = null
    },
    toggleSettings: () => {
      if (!snapshotFresh)
        return
      dialog = dialog?.kind === 'settings'
        ? null
        : { kind: 'settings' }
    },
    getQuery: () => query,
    clearQuery: () => {
      query = ''
    },
    getUndos: () => snapshot?.undos ?? [],
    getRedos: () => snapshot?.redos ?? [],
    isDragging: () => dragging,
    onUndo: performUndo,
    onRedo: performRedo,
    onUp: () => {
      if (parentFolderId)
        navigateToFolder(parentFolderId)
    },
    clearSelection,
    focusSearch: () => searchInput?.focus(),
  })
  const gridView = $derived(snapshot?.settings.gridView ?? SETTINGS_DEFAULTS.gridView)
  const sizes = $derived(tileSizesForView(gridView))
  const rows = $derived(rowsForGridView(gridView))
  const cell = $derived(
    Math.max(
      34,
      Math.min(
        snapshot?.settings.density === 'compact'
          ? 54
          : 56,
        Math.floor((viewportHeight - 279 - (rows - 1) * GAP) / rows),
      ),
    ),
  )
  const normalizedQuery = $derived(query.trim().toLowerCase())
  const visibleGroups = $derived.by(() => {
    if (normalizedQuery && snapshot) {
      return searchGroups(
        groups,
        snapshot.tree,
        currentFolderId,
        normalizedQuery,
        snapshot.appearance,
        gridView,
      )
    }
    return boardSequence(sequence)
  })
  const firstGroupHidden = $derived(
    !normalizedQuery && sequence.length > 1 && sequence[0].layout.length === 0,
  )
  const groupInsertions = $derived.by(() => {
    if (!dragging || normalizedQuery || !snapshot || !visibleGroups.length)
      return []
    const tree = snapshot.tree
    const insertions: { afterGroupId: string | null, parentId: string, index: number }[] = []
    const leading = visibleGroups[0]
    if (firstGroupHidden && leading?.parentId !== undefined) {
      const parent = nodes.get(leading.parentId)
      if (parent && canAddTo(parent, tree)) {
        insertions.push({
          afterGroupId: null,
          parentId: leading.parentId,
          index: leading.nativeIndex,
        })
      }
    }
    if (visibleGroups.length === 1) {
      const current = nodes.get(currentFolderId)
      if (current && canAddTo(current, tree)) {
        insertions.push({
          afterGroupId: visibleGroups[0].id,
          parentId: currentFolderId,
          index: current.children?.length ?? 0,
        })
      }
      return insertions
    }
    for (const [i, group] of visibleGroups.entries()) {
      const next = visibleGroups[i + 1]
      const parentId = next?.parentId ?? group.parentId
      if (parentId === undefined)
        continue
      const parent = nodes.get(parentId)
      if (!parent || !canAddTo(parent, tree))
        continue
      insertions.push({
        afterGroupId: group.id,
        parentId,
        index: next
          ? next.nativeIndex
          : group.nativeIndex + 1,
      })
    }
    return insertions
  })
  const settingsOpen = $derived(snapshot !== null && dialog?.kind === 'settings')
  const reducedMotion = $derived(prefersReducedMotion.current)
  const originalFavicons = $derived(
    snapshot?.settings.originalFavicons ?? SETTINGS_DEFAULTS.originalFavicons,
  )
  const effectiveSettings = $derived(snapshot?.settings ?? earlySettings)
  const tileBackground = $derived(
    (effectiveSettings?.backgroundMode ?? SETTINGS_DEFAULTS.backgroundMode) === 'tile',
  )
  setSnapshot(() => snapshot)
  setWorkspace(() => ({
    dragging,
    selectedId,
    reducedMotion,
    originalFavicons,
    tileBackground,
    sizes,
  }))

  function applySnapshot(value: Snapshot) {
    snapshotFresh = true
    if (snapshot && value.revision === snapshot.revision)
      return
    snapshot = value
    applyLocale(value.settings.language)
    queueSnapshotCache(value)
    if (!sweptMedia) {
      sweptMedia = true
      const background = value.settings.background
      const referenced = background.type === 'image' && isMediaKey(background.url ?? '')
        ? [background.url]
        : []
      sweepBackgroundMedia(referenced).catch((error) => {
        console.warn('[media] Unable to sweep orphaned background media.', error)
      })
    }
    const ids = new Set(flatten(value.tree).map(node => node.id))
    if (selectedId && !ids.has(selectedId)) {
      selectedId = null
    }
    resolvePlacement(value)
  }
  function resetBackgroundWithNotice(message: string) {
    showNotice(
      {
        message,
        actionLabel: $LL.app.turnOff(),
      },
      () => {
        void execute({
          type: 'settings.update',
          patch: {
            background: { ...BACKGROUND_DEFAULTS.color },
          },
        })
      },
    )
  }

  function showNotice(value: Notice, onAction?: () => void) {
    const tone = value.tone ?? 'success'
    const duration = tone === 'error'
      ? 9000
      : 4500
    const undoId = value.undoId
    const undoEntry
      = undoId === undefined
        ? undefined
        : snapshot?.undos.find(item => item.id === undoId)
    const redoEntry
      = undoId === undefined
        ? undefined
        : snapshot?.redos.find(item => item.id === undoId)
    const entry = undoEntry ?? redoEntry
    const onClick = onAction ?? (entry
      ? () => (undoEntry
        ? performUndo(entry.id)
        : performRedo(entry.id))
      : undefined)
    const actionLabel
      = value.actionLabel ?? (entry
        ? (undoEntry
          ? $LL.toast.undo()
          : $LL.toast.redo())
        : undefined)
    const action = actionLabel === undefined || onClick === undefined
      ? undefined
      : { label: actionLabel, onClick }
    const options = { duration, action, id: 'metromark-notice' }
    if (tone === 'error')
      toast.error(value.message, options)
    else if (tone === 'info')
      toast.info(value.message, options)
    else
      toast.success(value.message, options)
  }
  let settingsPending = $state(false)
  async function runCommand(command: Command): Promise<boolean> {
    if (!snapshotFresh)
      return false
    const trackBusy = command.type !== 'settings.update'
    if (trackBusy)
      busy = true
    try {
      const result = await client.execute(command)
      if (command.type === 'factory.reset') {
        layoutStager.reset()
        try {
          resetThemePreferences()
        }
        catch (error) {
          console.error('Theme reset failed:', error)
        }
        startResolved = true
        currentFolderId = firstContainer(snapshot?.tree ?? [])
        resetLastLocation()
      }
      if (result.changed)
        applySnapshot(result.snapshot)
      if (command.type === 'group.set')
        clearSelection()
      if (result.notice)
        showNotice(result.notice)
      return true
    }
    catch (error) {
      showNotice({
        message:
          error instanceof Error
            ? error.message
            : $LL.app.operationFailed(),
        tone: 'error',
      })
      try {
        applySnapshot(await client.snapshot())
      }
      catch {
      }
      return false
    }
    finally {
      if (trackBusy)
        busy = false
    }
  }
  const settingsDebouncer = new SettingsDebouncer(200, runCommand)
  async function execute(command: Command): Promise<boolean> {
    if (command.type === 'settings.update') {
      settingsPending = true
      try {
        return await settingsDebouncer.enqueue(command)
      }
      finally {
        settingsPending = false
      }
    }
    await settingsDebouncer.flush()
    return runCommand(command)
  }
  onMount(() => {
    let disposed = false
    const unsubscribe = client.subscribe(applySnapshot)
    void client.initialSettings()
      .then((value) => {
        if (!disposed && value && !snapshot)
          earlySettings = value
      })
      .catch(() => undefined)
    const loadWatchdog = !snapshot
      ? setTimeout(() => {
        if (!snapshot && !loadError)
          loadError = $LL.app.unableToLoad()
      }, 2000)
      : undefined
    void client
      .snapshot()
      .then((value) => {
        applySnapshot(value)
      })
      .catch((error: unknown) => {
        loadError
          = error instanceof Error
            ? error.message
            : $LL.app.unableToLoad()
        if (snapshot && !snapshotFresh) {
          showNotice(
            {
              message: loadError,
              actionLabel: $LL.status.reloadPage(),
            },
            () => window.location.reload(),
          )
        }
      })
    const resize = () => {
      viewportHeight = window.innerHeight
      smoothScroll.updateScroll()
    }
    resize()
    window.addEventListener('resize', resize)
    const handleLanguageChange = () => {
      if ((snapshot?.settings.language ?? SETTINGS_DEFAULTS.language) === 'auto')
        applyLocale('auto', { persist: false })
    }
    window.addEventListener('languagechange', handleLanguageChange)
    return () => {
      disposed = true
      unsubscribe()
      window.removeEventListener('languagechange', handleLanguageChange)
      void settingsDebouncer.flush()
      client.dispose()
      window.removeEventListener('resize', resize)
      layoutStager.reset()
      clearTimeout(gestureTimer)
      clearTimeout(loadWatchdog)
      clearTimeout(cacheTimer)
      smoothScroll.cancelSmoothScroll()
    }
  })
  $effect(() => {
    void visibleGroups
    void cell
    requestAnimationFrame(smoothScroll.updateScroll)
  })

  function navigateToFolder(id: string) {
    if (!id)
      return
    currentFolderId = id
    saveLastLocation(id)
    if (query)
      query = ''
    clearSelection()
    smoothScroll.cancelSmoothScroll()
    scroller?.scrollTo({ left: 0, behavior: 'instant' })
  }
  function activateFolder(id: string) {
    navigateToFolder(id)
  }
  function renameGroup(id: string, title: string) {
    void execute({ type: 'group.rename', id, title })
  }
  function reorderGroup(id: string, index: number) {
    const group = groups.find(item => item.id === id)
    if (!group?.parentId)
      return
    void execute({
      type: 'node.move',
      id,
      parentId: group.parentId,
      index,
    })
  }
  async function insertTile(tileId: string, parentId: string, index: number) {
    layoutStager.reset()
    const before = new Set(groups.map(group => group.id))
    const ok = await execute({
      type: 'group.extract',
      tileId,
      parentId,
      index,
    })
    if (!ok)
      return
    await tick()
    const created = groups.find(group => !before.has(group.id) && group.marked)
    if (!created)
      return
    requestAnimationFrame(() => {
      const header = scroller?.querySelector<HTMLElement>(
        `[data-group-id="${CSS.escape(created.id)}"] [data-testid="group-header"]`,
      )
      header?.focus({ preventScroll: true })
      header?.scrollIntoView({
        behavior: reducedMotion ? 'instant' : 'smooth',
        block: 'nearest',
        inline: 'nearest',
      })
    })
  }
  function handleSearch() {
    if (query.trim())
      clearSelection()
  }
  function defaultFolder() {
    const current = groups.find(group => group.id === currentFolderId && group.writable)
    if (current)
      return current.id
    return groups.find(group => group.writable)?.id ?? ''
  }
  function edit(spec: DialogSpec) {
    if (!snapshotFresh && spec.kind !== 'copy')
      return
    dialog = spec
    selectedId = spec.id ?? selectedId
  }
  function selectTile(event: MouseEvent, id: string) {
    event.preventDefault()
    const target = event.target instanceof Element
      ? event.target
      : null
    selectionOrigin = target?.closest<HTMLElement>('a, button') ?? null
    const keyboard = keyboardNav.kbMenu || (event.clientX === 0 && event.clientY === 0)
    keyboardNav.kbMenu = false
    selectedId = id
    selectionOrigin?.focus({ preventScroll: true })
    if (keyboard)
      focusRequest += 1
  }
  function blockNativeContextMenu(event: MouseEvent) {
    const target = event.target
    if (target instanceof Element
      && target.closest('input, textarea, [contenteditable="true"]')) {
      return
    }
    event.preventDefault()
  }
  function forwardContextMenu(props: Record<string, unknown>, event: MouseEvent) {
    if (!snapshotFresh)
      return
    const target = event.target
    if (target instanceof Element
      && !target.closest('[data-grid-id], [data-tile-id]')) {
      if (target.closest('input, textarea, [contenteditable="true"]'))
        return
      if (target.closest('[role="dialog"], [role="toolbar"]')) {
        event.preventDefault()
        return
      }
      if (target.closest('header, footer')
        && target.closest('button, a, select, label, [role="combobox"], [role="button"]')) {
        event.preventDefault()
        return
      }
    }
    handleContextMenu(event)
    const triggerContextMenu = props.oncontextmenu
    if (typeof triggerContextMenu === 'function')
      Reflect.apply(triggerContextMenu, undefined, [event])
  }
  function handleContextMenu(event: MouseEvent) {
    if (!snapshotFresh)
      return
    const target = event.target
    if (!(target instanceof Element))
      return
    const headerEl = target.closest<HTMLElement>('[data-testid="group-header"]')
    if (headerEl) {
      keyboardNav.kbMenu = false
      menuTarget = { target: 'group', id: headerEl.dataset.groupId ?? defaultFolder() }
      menuOrigin = headerEl
      return
    }
    const tileEl = target.closest<HTMLElement>('[data-grid-id], [data-tile-id]')
    if (tileEl) {
      const id = tileEl.dataset.gridId ?? tileEl.dataset.tileId
      const tile = id ? allTiles[id] : undefined
      if (id && tile?.writable) {
        selectTile(event, id)
        return
      }
      keyboardNav.kbMenu = false
      if (id) {
        menuTarget = { target: 'tile', id }
        menuOrigin = tileEl.closest<HTMLElement>('a, button') ?? tileEl
        return
      }
    }
    if (event.defaultPrevented)
      return
    keyboardNav.kbMenu = false
    const grid = target.closest<HTMLElement>('[data-testid="metro-grid"]')
    if (grid) {
      menuTarget = { target: 'group', id: grid.dataset.groupId ?? defaultFolder() }
      menuOrigin = grid
      return
    }
    clearSelection()
    menuTarget = {
      target: 'board',
      id: defaultFolder(),
    }
    menuOrigin = scroller
  }
  function handleMenuCloseAutoFocus(event: Event) {
    if (!menuOrigin)
      return
    event.preventDefault()
    menuOrigin.focus({ preventScroll: true })
  }
  function selectByGesture(id: string, event: PointerEvent) {
    const target = event.target instanceof Element
      ? event.target
      : null
    selectionOrigin = target?.closest<HTMLElement>('a, button') ?? null
    selectedId = toggleSelection(selectedId, id)
  }
  function clearSelection() {
    if (!selectedId)
      return
    const keyboard
      = document.activeElement instanceof HTMLElement
        && document.activeElement.closest('[role="toolbar"]') !== null
    selectedId = null
    if (keyboard)
      selectionOrigin?.focus({ preventScroll: true })
    selectionOrigin = null
  }
  function boardPointerDown(event: PointerEvent) {
    if (dragging)
      return
    const target = event.target instanceof Element
      ? event.target
      : null
    if (target?.closest('[data-grid-id], [data-tile-id]'))
      return
    clearSelection()
  }
  async function open(url: string, disposition: 'tab' | 'window') {
    try {
      await client.open(url, disposition)
    }
    catch (error) {
      showNotice({
        message:
          error instanceof Error
            ? error.message
            : $LL.app.unableToOpen(),
        tone: 'error',
      })
    }
  }
  async function copy(id: string) {
    const tile = allTiles[id]
    if (tile?.kind !== 'bookmark')
      return
    const url = tile.url
    if (!url)
      return
    try {
      await navigator.clipboard.writeText(url)
      showNotice({
        message: $LL.app.addressCopied(),
      })
    }
    catch {
      edit({ kind: 'copy', id })
    }
  }
  const menuCallbacks = {
    open,
    edit,
    copy,
    execute,
    clearSelection,
  }
  const contextGroup = $derived.by(() => {
    const target = menuTarget
    return target?.target === 'group'
      ? groups.find(group => group.id === target.id)
      : undefined
  })
  const contextTileMarked = $derived(
    contextTile !== undefined && snapshot?.groups[contextTile.id] === true,
  )
  const selectedTileMarked = $derived(
    selectedTile !== undefined && snapshot?.groups[selectedTile.id] === true,
  )
  const menuItems = $derived.by(() => {
    void $locale
    const target = menuTarget
    if (target?.target === 'tile') {
      return buildTileMenuItems(contextTile, menuCallbacks, {
        marked: contextTileMarked,
      })
    }
    if (target?.target === 'group') {
      return buildGroupMenuItems({
        node: nodes.get(target.id),
        group: contextGroup,
        convertible: target.id !== currentFolderId,
        callbacks: menuCallbacks,
      })
    }
    return buildBoardMenuItems({
      groups,
      selectedId,
      contextId: menuTarget?.id ?? '',
      defaultFolder: defaultFolder(),
      shaderBackground: snapshot?.settings.background.type === 'shader'
        ? snapshot.settings.background
        : undefined,
      youtubeBackground: snapshot?.settings.background.type === 'youtube'
        && snapshot.settings.background.url.trim() !== ''
        ? snapshot.settings.background
        : undefined,
      imageActive: snapshot?.settings.background.type === 'image'
        && snapshot.settings.background.url !== '',
      callbacks: menuCallbacks,
    })
  })
  interface MenuHeading {
    title: string
    subtitle?: string
  }
  function tileSubtitle(tile: typeof contextTile): string | undefined {
    if (!tile)
      return undefined
    return tile.kind === 'folder'
      ? $LL.app.folder()
      : tile.domain
  }
  const menuHeading = $derived.by<MenuHeading>(() => {
    void $locale
    if (menuTarget?.target === 'tile') {
      return {
        title: contextTile?.title ?? $LL.app.yourBoard(),
        subtitle: tileSubtitle(contextTile),
      }
    }
    if (menuTarget?.target === 'group') {
      return {
        title: contextGroup?.title || $LL.app.untitledFolder(),
        subtitle: contextGroup?.path.join(' / '),
      }
    }
    return {
      title: $LL.app.yourBoard(),
    }
  })
  const appBarMenuItems = $derived.by(() => {
    void $locale
    return buildAppBarMenuItems(selectedTile, menuCallbacks, {
      marked: selectedTileMarked,
    })
  })
  function resizeTile(id: string, size: TileSize) {
    void execute({
      type: 'tile.appearance',
      id,
      patch: { size },
    })
  }
  function boardDragStart() {
    dragging = true
    selectedId = null
    selectionOrigin = null
    layoutStager.hold()
    smoothScroll.cancelSmoothScroll()
    if (scroller)
      scroller.style.scrollBehavior = 'auto'
  }
  function dragStop() {
    clearTimeout(gestureTimer)
    layoutStager.release()
    gestureTimer = setTimeout(() => {
      dragging = false
      if (scroller)
        scroller.style.scrollBehavior = ''
    }, 180)
  }
  function performUndo(id: string) {
    void execute({ type: 'undo', id })
  }
  function performRedo(id: string) {
    void execute({ type: 'redo', id })
  }

  let pointerX = $state(-999)
  let pointerY = $state(-999)
</script>

<svelte:window
  onkeydown={keyboardNav.handleKey}
  oncontextmenu={blockNativeContextMenu}
  onpointermove={(event) => {
    pointerX = event.clientX
    pointerY = event.clientY
  }}
/>
<svelte:body style:--pointerX={`${pointerX}px`} style:--pointerY={`${pointerY}px`} />

<ThemeSync />
<Tooltip.Provider>
  <div id='shell' class='flex h-full overflow-hidden'>
    <ContextMenu.Root bind:open={menuOpen}>
      <ContextMenu.Trigger>
        {#snippet child({ props })}
          <div
            {...props}
            class='
              relative flex h-dvh min-w-0 flex-1 flex-col overflow-hidden
              text-(--foreground)
            '
            class:reduced={reducedMotion}
            oncontextmenu={event => forwardContextMenu(props, event)}
          >
            {#if effectiveSettings && (snapshot || !tileBackground)}
              <PageBackground
                background={effectiveSettings.background}
                {reducedMotion}
                scrollProgress={smoothScroll.scrollProgress}
                tileBackground={tileBackground}
                {scroller}
                onstruggle={() => resetBackgroundWithNotice($LL.app.animatedBackgroundPaused())}
                onyoutubeerror={() => resetBackgroundWithNotice($LL.app.backgroundYoutubeFailed())}
                onerror={() => resetBackgroundWithNotice($LL.app.backgroundImageFailed())}
              />
            {/if}

            <header class='group/header shrink-0 px-40 pt-8 max-lg:px-9 max-md:px-6 max-md:pt-6'>
              <div class='flex min-h-8 items-center pb-2'>
                {#if snapshot}
                  <div class='min-w-0 flex-1'>
                    <FolderBreadcrumb
                      segments={trail}
                      currentId={currentFolderId}
                      onnavigate={navigateToFolder}
                    />
                  </div>
                {/if}
              </div>
            </header>

            <Board
              bind:scroller
              provisional={!snapshotFresh}
              {loadError}
              {normalizedQuery}
              {visibleGroups}
              currentGroupId={currentGroup?.id ?? null}
              insertions={groupInsertions}
              onInsertTile={insertTile}
              {cell}
              tiles={allTiles}
              {layoutStager}
              {smoothScroll}
              preview={client.mode === 'preview'}
              {query}
              onClearSearch={() => (query = '')}
              onDragStart={boardDragStart}
              onDragStop={dragStop}
              onSelect={selectByGesture}
              onblocked={() => showNotice({
                message: $LL.urlErrors.unsafeScheme(),
                tone: 'error',
              })}
              onActivateFolder={activateFolder}
              onResizeTile={resizeTile}
              onRenameGroup={renameGroup}
              onReorderGroup={reorderGroup}
              onAdd={parentId => edit({ kind: 'bookmark', parentId })}
              onBoardPointerDown={boardPointerDown}
            />

            <WorkspaceFooter
              bind:query
              bind:searchInput
              {visibleGroups}
              activeGroup={smoothScroll.activeGroup}
              canScroll={smoothScroll.canScroll}
              scrollProgress={smoothScroll.scrollProgress}
              preview={client.mode === 'preview' && !hideDemoBadge}
              busy={busy || settingsPending}
              onSearch={handleSearch}
              onJump={smoothScroll.jump}
              onScroll={smoothScroll.scroll}
            />
            {#if selectedTile && !dragging && snapshotFresh}
              <div
                class='fixed inset-x-0 bottom-0 z-50'
                transition:fly={{
                  y: 64,
                  duration: reducedMotion ? 0 : 200,
                }}
              >
                <MetroAppBar
                  title={selectedTile.title}
                  subtitle={tileSubtitle(selectedTile)}
                  size={selectedTile.size}
                  writable={selectedTile.writable}
                  kind={selectedTile.kind}
                  sizes={sizes}
                  {focusRequest}
                  menuItems={appBarMenuItems}
                  onresize={size => resizeTile(selectedTile.id, size)}
                  onedit={selectedTile.kind === 'folder'
                    ? () => edit({ kind: 'rename', id: selectedTile.id })
                    : () => edit({ kind: 'bookmark', id: selectedTile.id })}
                  onmove={() => edit({ kind: 'move', id: selectedTile.id })}
                  ondelete={selectedTile.kind === 'folder'
                    ? () => edit({ kind: 'delete', id: selectedTile.id })
                    : () => {
                      void execute({ type: 'node.remove', id: selectedTile.id })
                    }}
                  onclear={clearSelection}
                />
              </div>
            {/if}
            {#if dialog && snapshot && dialog.kind !== 'settings'}
              {#key JSON.stringify(dialog)}
                <Editor
                  spec={dialog}
                  oncommand={execute}
                  onclose={() => (dialog = null)}
                />
              {/key}
            {/if}
          </div>
        {/snippet}
      </ContextMenu.Trigger>
      <ContextMenu.Content
        bind:ref={menuContentEl}
        class='w-65'
        aria-label={menuTarget?.target === 'tile'
          ? $LL.app.actionsFor({ title: contextTile?.title ?? $LL.app.tile() })
          : menuTarget?.target === 'group'
          ? $LL.app.actionsFor({ title: contextGroup?.title || $LL.app.untitledFolder() })
          : $LL.app.boardActions()}
        onOpenAutoFocus={event => focusFirstMenuItem(event, menuContentEl)}
        onCloseAutoFocus={handleMenuCloseAutoFocus}
      >
        <ContextMenuHeading title={menuHeading.title} subtitle={menuHeading.subtitle} />
        <MenuItems items={menuItems} variant='context' />
        {#if contextTile}
          <TileSizeGrid
            size={contextTile.size}
            sizes={sizes}
            onresize={size => resizeTile(contextTile.id, size)}
          />
        {/if}
      </ContextMenu.Content>
    </ContextMenu.Root>
    <SettingsDrawer
      open={settingsOpen}
      settings={snapshot?.settings}
      oncommand={execute}
      onclose={() => (dialog = null)}
      onresetpreview={client.resetPreview
        ? async () => {
          applySnapshot(await client.resetPreview!())
          showNotice({
            message: $LL.app.sampleRestored(),
          })
        }
        : undefined}
    />
  </div>
  <Toaster position='bottom-center' closeButton offset='5rem' />
</Tooltip.Provider>
