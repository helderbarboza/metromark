<script lang='ts'>
  import type { DialogSpec } from '$lib/components/organisms/editor/dialog-spec'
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
  import MenuItems from '$lib/components/molecules/MenuItems.svelte'
  import TileSizeGrid from '$lib/components/molecules/TileSizeGrid.svelte'
  import WorkspaceFooter from '$lib/components/molecules/WorkspaceFooter.svelte'
  import Board from '$lib/components/organisms/Board.svelte'
  import Editor from '$lib/components/organisms/Editor.svelte'
  import MetroAppBar from '$lib/components/organisms/MetroAppBar.svelte'
  import PageBackground from '$lib/components/organisms/PageBackground.svelte'
  import RootsSelect from '$lib/components/organisms/RootsSelect.svelte'
  import SettingsDrawer from '$lib/components/organisms/SettingsDrawer.svelte'
  import ThemeSync from '$lib/components/ThemeSync.svelte'
  import * as ContextMenu from '$lib/components/ui/context-menu'
  import { Toaster } from '$lib/components/ui/sonner'
  import * as Tooltip from '$lib/components/ui/tooltip'
  import { BACKGROUND_DEFAULTS, SETTINGS_DEFAULTS } from '$lib/config'
  import { toggleSelection } from '$lib/interaction'
  import { KeyboardNav } from '$lib/keyboard-nav'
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
  import { loadRootFilter, resetRootFilter, saveRootFilter } from '$lib/root-filter'
  import { SettingsDebouncer } from '$lib/settings-debounce'
  import { scrollGroupIntoView, SmoothScroller } from '$lib/smooth-scroll.svelte'
  import { setSnapshot } from '$lib/snapshot-context'
  import { resetThemePreferences } from '$lib/theme-picker'
  import {
    flatten,
    indexTree,
    isBookmark,
    projectGroups,
  } from '$lib/tree'
  import { filterVisibleGroups } from '$lib/visible-groups'
  import { setWorkspace } from '$lib/workspace-context'
  import { onMount } from 'svelte'
  import { toast } from 'svelte-sonner'
  import { MediaQuery } from 'svelte/reactivity'
  import { fly } from 'svelte/transition'

  applyLocale(provisionalLanguageSetting(), { persist: false })

  const { client, hideDemoBadge = false }: { client: Client, hideDemoBadge?: boolean } = $props()
  let snapshot = $state.raw<Snapshot | null>(null)
  let sweptMedia = false
  let loadError = $state('')
  let query = $state('')
  let rootFilter = $state(loadRootFilter())
  let dragging = $state(false)
  let selectedId = $state<string | null>(null)
  let selectionOrigin = $state<HTMLElement | null>(null)
  let focusRequest = $state(0)
  let busy = $state(false)
  let now = $state(Date.now())
  let viewportHeight = $state(800)
  let scroller = $state<HTMLElement | null>(null)
  let searchInput = $state<HTMLInputElement | null>(null)
  let flashGroup = $state<string | null>(null)
  let flashTimer: ReturnType<typeof setTimeout> | undefined
  const layoutStager = new LayoutStager(execute)
  let gestureTimer: ReturnType<typeof setTimeout> | undefined
  let dialog = $state<DialogSpec | null>(null)
  let menuTarget = $state<{
    target: 'tile' | 'board'
    id: string
  } | null>(null)
  let menuOpen = $state(false)
  let menuOrigin: HTMLElement | null = null
  let menuContentEl = $state<HTMLDivElement | null>(null)
  const smoothScroll = new SmoothScroller({
    getScroller: () => scroller,
    isReducedMotion: () => snapshot?.settings.reducedMotion ?? SETTINGS_DEFAULTS.reducedMotion,
    isMenuOpen: () => menuOpen,
    closeMenu: () => {
      menuOpen = false
    },
  })
  const keyboardNav = new KeyboardNav({
    isMenuOpen: () => menuOpen,
    getDialog: () => dialog,
    closeDialog: () => {
      dialog = null
    },
    getQuery: () => query,
    clearQuery: () => {
      query = ''
    },
    getUndos: () => snapshot?.undos ?? [],
    getNow: () => now,
    isDragging: () => dragging,
    onUndo: performUndo,
    clearSelection,
    focusSearch: () => searchInput?.focus(),
  })

  let groupsCache: {
    tree: Snapshot['tree']
    appearance: Snapshot['appearance']
    layouts: Snapshot['layouts']
    gridView: Snapshot['settings']['gridView']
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
      && groupsCache.gridView === gridView
    ) {
      return groupsCache.groups
    }
    const projected = projectGroups(snapshot)
    groupsCache = {
      tree: snapshot.tree,
      appearance: snapshot.appearance,
      layouts: snapshot.layouts,
      gridView,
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
  const visibleGroups = $derived(
    filterVisibleGroups(groups, rootFilter, normalizedQuery, snapshot?.appearance, gridView),
  )
  const settingsOpen = $derived(snapshot !== null && dialog?.kind === 'settings')
  const osReducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)')
  const reducedMotion = $derived(
    snapshot?.settings.reducedMotion || osReducedMotion.current,
  )
  const originalFavicons = $derived(
    snapshot?.settings.originalFavicons ?? SETTINGS_DEFAULTS.originalFavicons,
  )
  const tileBackground = $derived(
    (snapshot?.settings.backgroundMode ?? SETTINGS_DEFAULTS.backgroundMode) === 'tile',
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
    if (snapshot && value.revision === snapshot.revision)
      return
    snapshot = value
    applyLocale(value.settings.language)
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
    if (rootFilter !== 'all' && !ids.has(rootFilter)) {
      rootFilter = 'all'
    }
  }
  function resetBackgroundWithNotice(message: string) {
    showNotice(
      {
        message,
        actionLabel: $LL.app.turnOff(),
      },
      undefined,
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

  function showNotice(value: Notice, expiration?: number, onAction?: () => void) {
    const tone = value.tone ?? 'success'
    const duration
      = expiration !== undefined
        ? Math.max(expiration - Date.now(), 0)
        : tone === 'error'
        ? 9000
        : 4500
    const undoId = value.undoId
    const undoEntry
      = undoId === undefined
        ? undefined
        : snapshot?.undos.find(
          item => item.id === undoId && item.expiresAt > Date.now(),
        )
    const onClick = onAction ?? (undoEntry
      ? () => performUndo(undoEntry.id)
      : undefined)
    const actionLabel
      = value.actionLabel ?? (undoEntry
        ? $LL.toast.undo()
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
        rootFilter = 'all'
        resetRootFilter()
      }
      if (result.changed)
        applySnapshot(result.snapshot)
      if (result.notice) {
        showNotice(
          result.notice,
          result.notice.undoId
            ? result.snapshot.undos.find(
              entry => entry.id === result.notice?.undoId,
            )?.expiresAt
            : undefined,
        )
      }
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
    const unsubscribe = client.subscribe(applySnapshot)
    void client
      .snapshot()
      .then((value) => {
        applySnapshot(value)
        const pending = value.undos
          .filter(entry => entry.expiresAt > Date.now())
          .at(-1)
        if (pending) {
          showNotice(
            { message: pending.label, undoId: pending.id },
            pending.expiresAt,
          )
        }
      })
      .catch((error: unknown) => {
        loadError
          = error instanceof Error
            ? error.message
            : $LL.app.unableToLoad()
      })
    const resize = () => {
      viewportHeight = window.innerHeight
      smoothScroll.updateScroll()
    }
    resize()
    window.addEventListener('resize', resize)
    const clock = setInterval(() => {
      now = Date.now()
    }, 300)
    const handleLanguageChange = () => {
      if ((snapshot?.settings.language ?? SETTINGS_DEFAULTS.language) === 'auto')
        applyLocale('auto', { persist: false })
    }
    window.addEventListener('languagechange', handleLanguageChange)
    return () => {
      unsubscribe()
      window.removeEventListener('languagechange', handleLanguageChange)
      void settingsDebouncer.flush()
      client.dispose()
      window.removeEventListener('resize', resize)
      clearInterval(clock)
      layoutStager.reset()
      clearTimeout(gestureTimer)
      clearTimeout(flashTimer)
      smoothScroll.cancelSmoothScroll()
    }
  })
  $effect(() => {
    saveRootFilter(rootFilter)
  })
  $effect(() => {
    void visibleGroups
    void cell
    requestAnimationFrame(smoothScroll.updateScroll)
  })

  function selectRoot(id: string) {
    rootFilter = id
    smoothScroll.cancelSmoothScroll()
    scroller?.scrollTo({
      left: 0,
      behavior: snapshot?.settings.reducedMotion ? 'instant' : 'smooth',
    })
  }
  function activateFolder(id: string) {
    if (rootFilter !== 'all')
      rootFilter = 'all'
    if (query)
      query = ''
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const element = scroller?.querySelector<HTMLElement>(`[data-group-id="${CSS.escape(id)}"]`)
      if (!element || !scroller)
        return
      smoothScroll.cancelSmoothScroll()
      scrollGroupIntoView(scroller, element, snapshot?.settings.reducedMotion ?? false)
      flashGroup = id
      clearTimeout(flashTimer)
      flashTimer = setTimeout(() => (flashGroup = null), 1000)
    }))
  }
  function handleSearch() {
    if (query.trim())
      clearSelection()
  }
  function defaultFolder() {
    return (
      groups.find(group => group.id === rootFilter && group.writable)?.id
      ?? groups.find(group => group.writable)?.id
      ?? ''
    )
  }
  function edit(spec: DialogSpec) {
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
    const target = event.target
    if (target instanceof Element
      && target.closest('[data-testid="group-header"]')) {
      event.preventDefault()
      return
    }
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
    const target = event.target
    if (target instanceof Element && target.closest('[data-testid="group-header"]'))
      return
    if (!(target instanceof Element))
      return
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
      menuTarget = { target: 'board', id: grid.dataset.groupId ?? defaultFolder() }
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
  const menuItems = $derived.by(() => {
    void $locale
    return menuTarget?.target === 'tile'
      ? buildTileMenuItems(contextTile, menuCallbacks)
      : buildBoardMenuItems({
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
    return menuTarget?.target === 'tile'
      ? {
        title: contextTile?.title ?? $LL.app.yourBoard(),
        subtitle: tileSubtitle(contextTile),
      }
      : {
        title: $LL.app.yourBoard(),
      }
  })
  const appBarMenuItems = $derived.by(() => {
    void $locale
    return buildAppBarMenuItems(selectedTile, menuCallbacks)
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
    smoothScroll.cancelSmoothScroll()
    if (scroller)
      scroller.style.scrollBehavior = 'auto'
  }
  function dragStop() {
    clearTimeout(gestureTimer)
    gestureTimer = setTimeout(() => {
      dragging = false
      if (scroller)
        scroller.style.scrollBehavior = ''
    }, 180)
  }
  function performUndo(id: string) {
    if (snapshot?.undos.find(entry => entry.id === id)?.needsDestination)
      edit({ kind: 'restore', undoId: id })
    else void execute({ type: 'undo', id })
  }
</script>

<svelte:window onkeydown={keyboardNav.handleKey} oncontextmenu={blockNativeContextMenu} />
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
            class:reduced={snapshot?.settings.reducedMotion}
            oncontextmenu={event => forwardContextMenu(props, event)}
          >
            {#if snapshot}
              <PageBackground
                background={snapshot.settings.background}
                {reducedMotion}
                scrollProgress={smoothScroll.scrollProgress}
                tileBackground={tileBackground}
                {scroller}
                onstruggle={() => resetBackgroundWithNotice($LL.app.animatedBackgroundPaused())}
                onyoutubeerror={() => resetBackgroundWithNotice($LL.app.backgroundYoutubeFailed())}
                onerror={() => resetBackgroundWithNotice($LL.app.backgroundImageFailed())}
              />
            {/if}

            <header class='shrink-0 px-40 pt-8 max-lg:px-9 max-md:px-6 max-md:pt-6'>
              <div class='flex items-center justify-between gap-5 pb-3.5 max-sm:pb-2.5'>
                <RootsSelect
                  {roots}
                  {rootFilter}
                  onSelect={selectRoot}
                />
              </div>
            </header>

            {#snippet groupMenu(group: GroupView)}
              <MenuItems
                variant='context'
                items={buildGroupMenuItems({
                  node: nodes.get(group.id),
                  group,
                  callbacks: menuCallbacks,
                })}
              />
            {/snippet}

            <Board
              bind:scroller
              {loadError}
              {normalizedQuery}
              {visibleGroups}
              {cell}
              tiles={allTiles}
              {layoutStager}
              {smoothScroll}
              {flashGroup}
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
              {groupMenu}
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
            {#if selectedTile && !dragging}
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
                    ? undefined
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
