<script lang='ts'>
  import type { GroupView, Layout, TileSize, TileView } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import BookmarkTile from '$lib/components/organisms/BookmarkTile.svelte'
  import FolderTile from '$lib/components/organisms/FolderTile.svelte'
  import GridTile from '$lib/components/organisms/GridTile.svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Empty from '$lib/components/ui/empty'
  import { gapZones, resolveGapTarget } from '$lib/group-reorder'
  import { DRAG_PX } from '$lib/interaction'
  import { inspectLaunchUrl } from '$lib/launch-url'
  import {
    cellsToPx,
    DOCK_ROWS,
    EMPTY_GROUP_COLS,
    ENGINE_COL_HEADROOM,
    GAP,
    layoutItemStyle,
    MAX_TILE_COLS,
    MIN_ENGINE_COLS,
    MIN_GROUP_COLS,
    ROWS,
    sizeOf,
    usedCols,
  } from '$lib/layout'
  import { setTileGrid } from '$lib/tile-grid-context'
  import { cn } from '$lib/utils.js'
  import { getWorkspace, hasWorkspace } from '$lib/workspace-context'
  import {
    createGridContainer,
    createGridPlaceholder,
    horizontalCompactor,
  } from '@snapgridjs/svelte'
  import { untrack } from 'svelte'

  interface Props {
    group: GroupView
    layout: Layout
    tiles: Record<string, TileView>
    cell: number
    rows?: number
    draggable: boolean
    provisional?: boolean
    showDomains: boolean
    preview: boolean
    header?: 'none' | 'title'
    editable?: boolean
    reorderable?: boolean
    siblingGroups?: number
    onLayoutChange: (id: string, layout: Layout) => void
    onDragStart: () => void
    onDragStop: () => void
    onSelect: (id: string, event: PointerEvent) => void
    onblocked?: (url: string) => void
    onResizeTile?: (id: string, size: TileSize) => void
    onActivateFolder?: (id: string) => void
    onRename?: (id: string, title: string) => void
    onReorder?: (id: string, index: number) => void
    scroller?: HTMLElement | null
    onAutoScroll?: (delta: number) => void
    onAdd: (folderId: string) => void
  }

  const {
    group,
    layout,
    tiles,
    cell,
    rows = ROWS,
    draggable,
    provisional,
    showDomains,
    preview,
    header = 'title',
    editable = false,
    reorderable = false,
    siblingGroups = 0,
    onLayoutChange,
    onDragStart,
    onDragStop,
    onSelect,
    onblocked,
    onResizeTile,
    onActivateFolder,
    onRename,
    onReorder,
    scroller = null,
    onAutoScroll,
    onAdd,
  }: Props = $props()

  const readWorkspace = hasWorkspace()
    ? getWorkspace()
    : undefined
  const dragging = $derived(readWorkspace?.().dragging ?? false)
  const selectedId = $derived(readWorkspace?.().selectedId ?? null)
  const tileBackground = $derived(readWorkspace?.().tileBackground ?? false)

  let liveCols = $state(0)
  let headerEl = $state<HTMLDivElement | null>(null)
  let titleEl = $state<HTMLInputElement | null>(null)
  let editing = $state(false)
  let draft = $state(untrack(() => group.title))
  let originalTitle = ''
  let headerDrag = $state<{ pointerId: number, startX: number, active: boolean } | null>(null)
  let gapIndex = $state<number | null>(null)
  let reorderRails = $state<{ index: number, left: number, top: number, height: number }[]>([])
  let ghost = $state<{ left: number, top: number } | null>(null)
  let autoScrollFrame: number | null = null
  let autoScrollSpeed = 0
  let lastPointerX = 0
  const AUTO_SCROLL_EDGE_PX = 60
  const AUTO_SCROLL_MAX_STEP = 36

  const canEdit = $derived(editable && group.mutable && header === 'title')
  const canReorder = $derived(reorderable && header === 'title' && siblingGroups > 0)
  const showPlaceholder = $derived(draft.trim().length === 0)

  $effect(() => {
    const title = group.title
    if (!editing)
      draft = title
  })

  $effect(() => {
    if (editing)
      titleEl?.select()
  })

  function beginTitleEdit() {
    if (!canEdit || editing)
      return
    editing = true
    originalTitle = group.title
  }
  function commitTitle() {
    if (!editing)
      return
    editing = false
    const next = draft.trim()
    if (next !== originalTitle)
      onRename?.(group.id, next)
  }
  function cancelTitle() {
    if (!editing)
      return
    editing = false
    draft = originalTitle
  }
  function titleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault()
      titleEl?.blur()
    }
    else if (event.key === 'Escape') {
      event.preventDefault()
      cancelTitle()
      titleEl?.blur()
    }
  }

  function siblingHeaders(): HTMLElement[] {
    return [
      ...document.querySelectorAll<HTMLElement>('[data-group-header]'),
    ]
      .filter(header => header.dataset.groupParent === (group.parentId ?? ''))
      .sort((a, b) => Number(a.dataset.groupIndex) - Number(b.dataset.groupIndex))
  }

  function columnRect(element: HTMLElement): DOMRect {
    return element.closest<HTMLElement>('[data-testid="metro-group"]')?.getBoundingClientRect()
      ?? element.getBoundingClientRect()
  }

  const RAIL_OFFSET = 13.6

  function parentColumn(): DOMRect | null {
    const parentId = group.parentId
    if (!parentId)
      return null
    return document
      .querySelector<HTMLElement>(
        `[data-testid="metro-group"][data-group-id="${CSS.escape(parentId)}"]`,
      )
      ?.getBoundingClientRect() ?? null
  }

  function updateRail(clientX: number) {
    const elements = siblingHeaders()
      .filter(element => element.dataset.groupId !== group.id)
    const columns = elements.map(element => columnRect(element))
    const preceding = [
      parentColumn(),
      ...columns,
    ].filter((column): column is DOMRect => column !== null)
    const rails = preceding.map((column, index) => {
      const next = columns[index]
      const left = next
        ? (column.right + next.left) / 2 - 8
        : column.right + RAIL_OFFSET
      return {
        index,
        left,
        top: column.top,
        height: column.height,
      }
    })
    reorderRails = rails
    const scrollerRect = scroller?.getBoundingClientRect()
    const zones = gapZones(rails.map(rail => rail.left), {
      left: scrollerRect?.left ?? 0,
      right: scrollerRect?.right ?? window.innerWidth,
    })
    gapIndex = resolveGapTarget(clientX, zones)
  }

  function updateAutoScroll(clientX: number) {
    lastPointerX = clientX
    const rect = scroller?.getBoundingClientRect()
    if (!rect) {
      autoScrollSpeed = 0
      return
    }
    const edge = AUTO_SCROLL_EDGE_PX
    const fromLeft = clientX - rect.left
    const fromRight = rect.right - clientX
    if (fromLeft < edge) {
      autoScrollSpeed = -Math.ceil(
        (edge - Math.max(0, fromLeft)) / edge * AUTO_SCROLL_MAX_STEP,
      )
    }
    else if (fromRight < edge) {
      autoScrollSpeed = Math.ceil(
        (edge - Math.max(0, fromRight)) / edge * AUTO_SCROLL_MAX_STEP,
      )
    }
    else {
      autoScrollSpeed = 0
    }
    if (autoScrollSpeed !== 0 && autoScrollFrame === null)
      autoScrollFrame = requestAnimationFrame(tickAutoScroll)
  }

  function tickAutoScroll() {
    autoScrollFrame = null
    if (autoScrollSpeed === 0)
      return
    onAutoScroll?.(autoScrollSpeed)
    updateRail(lastPointerX)
    autoScrollFrame = requestAnimationFrame(tickAutoScroll)
  }

  function stopAutoScroll() {
    autoScrollSpeed = 0
    if (autoScrollFrame !== null)
      cancelAnimationFrame(autoScrollFrame)
    autoScrollFrame = null
  }

  function startReorder(event: PointerEvent) {
    const target = event.currentTarget
    if (!canReorder || event.button !== 0 || !(target instanceof HTMLElement))
      return
    event.preventDefault()
    target.setPointerCapture(event.pointerId)
    headerDrag = { pointerId: event.pointerId, startX: event.clientX, active: false }
  }

  function moveReorder(event: PointerEvent) {
    if (!headerDrag || event.pointerId !== headerDrag.pointerId)
      return
    if (!headerDrag.active && Math.abs(event.clientX - headerDrag.startX) < 4)
      return
    headerDrag.active = true
    ghost = { left: event.clientX + 14, top: event.clientY + 14 }
    updateRail(event.clientX)
    updateAutoScroll(event.clientX)
  }

  function finishReorder(apply: boolean) {
    const active = headerDrag?.active ?? false
    const gap = gapIndex
    headerDrag = null
    gapIndex = null
    reorderRails = []
    ghost = null
    stopAutoScroll()
    if (!apply || !active || gap === null)
      return
    const headers = siblingHeaders()
      .filter(header => header.dataset.groupId !== group.id)
    const anchor = gap < headers.length
      ? Number(headers[gap].dataset.groupIndex)
      : Number(headers[headers.length - 1]?.dataset.groupIndex ?? -1) + 1
    if (anchor !== group.nativeIndex)
      onReorder?.(group.id, anchor)
  }

  function endReorder(event: PointerEvent) {
    if (!headerDrag || event.pointerId !== headerDrag.pointerId)
      return
    finishReorder(true)
  }

  function handleReorderKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && headerDrag) {
      event.preventDefault()
      finishReorder(false)
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
      return
    event.preventDefault()
    const siblings = siblingHeaders()
    const position = siblings.findIndex(header => header.dataset.groupId === group.id)
    const target = siblings[position + (event.key === 'ArrowLeft'
      ? -1
      : 1)]
    if (!target)
      return
    onReorder?.(group.id, Number(target.dataset.groupIndex))
  }

  setTileGrid(() => ({ cell, gap: GAP }))

  const cols = $derived(Math.max(
    usedCols(layout),
    liveCols,
    group.layout.length ? MIN_GROUP_COLS : EMPTY_GROUP_COLS,
  ))

  const visibleWidth = $derived(cellsToPx(cols, cell))
  const engineCols = $derived(Math.max(
    usedCols(layout) + ENGINE_COL_HEADROOM,
    layout.length * MAX_TILE_COLS + ENGINE_COL_HEADROOM,
    MIN_ENGINE_COLS,
  ))
  const movable = $derived(draggable && group.writable)
  const compactEmptyState = $derived(rows <= DOCK_ROWS)
  const showEmptyDescription = $derived(!compactEmptyState || cellsToPx(rows, cell) >= 100)

  const draggableEntries = $derived(layout.flatMap((entry) => {
    const tile = tiles[entry.i]
    return movable && tile?.writable
      ? [
        { entry, tile },
      ]
      : []
  }))

  const staticEntries = $derived(layout.flatMap((entry) => {
    const tile = tiles[entry.i]
    return tile && !(movable && tile.writable)
      ? [
        { entry, tile },
      ]
      : []
  }))

  const container = createGridContainer(() => ({
    id: `grid:${group.id}`,

    layout,

    width: cellsToPx(engineCols, cell, GAP),

    gridConfig: {
      cols: engineCols,
      rowHeight: cell,
      margin: [GAP, GAP],
      containerPadding: [0, 0],

      maxRows: rows,
    },

    compactor: horizontalCompactor,

    autoSize: false,
    isResizable: false,
    isDraggable: movable,

    dragConfig: {
      enabled: movable,
      bounded: false,
      snapToGrid: false,

      threshold: DRAG_PX,
      touchHold: 0,
    },

    onLayoutChange: (next) => {
      onLayoutChange(group.id, next)
    },

    onDragStart: () => {
      liveCols = usedCols(layout)
      onDragStart()
    },

    onDrag: (previewLayout) => {
      liveCols = Math.max(liveCols, usedCols(previewLayout))
    },

    onDragStop: () => {
      liveCols = 0
      onDragStop()
    },
  }))

  const placeholder = createGridPlaceholder(container.group)
  function launch(event: MouseEvent) {
    if (dragging)
      event.preventDefault()
  }
</script>

<section
  data-testid='metro-group'
  data-group-id={group.id}
  class='flex-none transition-[width] duration-150 motion-reduce:transition-none'
  style:width='{visibleWidth}px'
  aria-label={group.path.join(' / ') || $LL.app.ungroupedBookmarks()}
  class:w-0!={headerDrag?.active}
>
  {#if header === 'title'}
    <div
      bind:this={headerEl}
      tabindex='-1'
      class='
        group relative flex h-10 items-center gap-2 pb-4.25 text-foreground drop-shadow-sm
        outline-none
        focus-visible:outline-2 focus-visible:outline-offset-2
        focus-visible:outline-(--primary)
      '
      data-testid='group-header'
      data-group-header=''
      data-group-id={group.id}
      data-group-parent={group.parentId ?? ''}
      data-group-index={group.nativeIndex}
    >
      {#if !group.writable}
        <Icon name='lock' class='size-3 shrink-0' />
      {/if}
      <div
        class='
          relative size-full min-w-0 flex-1
          *:size-full *:min-w-0 *:py-0 *:text-base *:font-semibold *:outline-none
        '
      >
        {#if canEdit && editing}
          <input
            bind:this={titleEl}
            bind:value={draft}
            aria-label={$LL.app.renameGroup({ title: group.title || $LL.app.untitledFolder() })}
            spellcheck='false'
            class='bg-background text-foreground'
            onblur={commitTitle}
            onkeydown={titleKeydown}
          />
        {:else}
          <button
            type='button'
            class='inline-block size-full truncate text-left outline-none'
            onclick={beginTitleEdit}
          >{group.title}</button>
        {/if}
        {#if showPlaceholder}
          <span
            class='
              pointer-events-none absolute inset-y-0 left-0 w-full truncate
              text-base/tight font-semibold text-(--muted-foreground) opacity-0
              transition-opacity
              group-focus-within:opacity-100
              group-hover:opacity-100
            '
            aria-hidden='true'
          >
            {$LL.app.untitledFolder()}
          </span>
        {/if}
      </div>
      {#if canReorder}
        <button
          type='button'
          class='
            inline-flex shrink-0 touch-none items-center justify-center rounded-sm
            opacity-0 transition-opacity outline-none
            group-focus-within:opacity-100
            group-hover:opacity-100
            focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50
            pointer-coarse:opacity-100
          '
          aria-label={$LL.app.reorderGroup({ title: group.title || $LL.app.untitledFolder() })}
          onpointerdown={startReorder}
          onpointermove={moveReorder}
          onpointerup={endReorder}
          onpointercancel={endReorder}
          onkeydown={handleReorderKey}
        >
          <Icon name='reorderDots' class='size-4' />
        </button>
      {/if}
    </div>
  {/if}
  {#each reorderRails as rail (rail.index)}
    {@const active = rail.index === gapIndex}
    <div
      data-testid={active ? 'group-reorder-rail' : 'group-reorder-rail-idle'}
      data-gap-index={rail.index}
      data-drop-target={active}
      class='pointer-events-none fixed z-50 w-4'
      style:left='{rail.left}px'
      style:top='{rail.top}px'
      style:height='{rail.height}px'
      aria-hidden='true'
    >
      <div
        class={cn(
          'absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 transition-colors',
          active && 'bg-(--primary)',
        )}
      >
      </div>
    </div>
  {/each}
  {#if ghost}
    <div
      class='
        pointer-events-none fixed z-50 max-w-60 truncate rounded-full bg-(--card) px-3
        py-1 text-xs font-semibold text-(--foreground) opacity-80 shadow-md ring-1
        ring-(--border)
      '
      data-testid='group-drag-ghost'
      style:left='{ghost.left}px'
      style:top='{ghost.top}px'
      aria-hidden='true'
    >
      {group.title || $LL.app.untitledFolder()}
    </div>
  {/if}
  <div
{@attach container.attach}
    style='{container.style} width: {visibleWidth}px; height: {cellsToPx(rows, cell)}px;'
    class={cn(
      'relative',
      container.isDropTarget && 'outline outline-offset-[6px] outline-(--primary)',
    )}
    class:opacity-0={headerDrag?.active}
    data-testid='metro-grid'
    role='group'
    aria-label={$LL.app.tilesIn({
      path: group.path.join(' / '),
    })}
    data-group-id={group.id}
  >
    {#each draggableEntries as { entry, tile } (entry.i)}
      <GridTile
        id={entry.i}
        group={container.group}
        {entry}
        {cell}
        {tile}
        {showDomains}
        {preview}
        onselect={onSelect}
        {onblocked}
        onactivate={onActivateFolder}
        onresize={onResizeTile && (size => onResizeTile(entry.i, size))}
      />
    {/each}
    {#each staticEntries as { entry, tile } (entry.i)}
      {@const folderTile = tile.kind === 'folder'
        ? tile
        : undefined}
      {@const bookmarkTile = tile.kind === 'bookmark'
        ? tile
        : undefined}
      <div
        class='
          p,width,height] absolute transition-[left,top,width,height] duration-150
          motion-reduce:transition-none
        '
        style={layoutItemStyle(entry, cell)}
      >
        {#if folderTile}
          <FolderTile
            tile={folderTile}
            size={sizeOf(entry)}
            selected={selectedId === entry.i}
            {tileBackground}
            ariaLabel={$LL.app.folderTileSummary({ title: folderTile.title })}
            onclick={() => onActivateFolder?.(entry.i)}
            class='block size-full'
            dataTestId='folder-tile'
            dataTileId={entry.i}
            onresize={folderTile.writable && onResizeTile
              ? size => onResizeTile(entry.i, size)
              : undefined}
          />
        {:else if bookmarkTile}
          {@const target = inspectLaunchUrl(bookmarkTile.url)}
          <BookmarkTile
            tile={bookmarkTile}
            size={sizeOf(entry)}
            selected={selectedId === entry.i}
            {tileBackground}
            domain={bookmarkTile.domain}
            showDomain={showDomains}
            as={target.ok ? 'a' : 'button'}
            href={target.ok ? target.url : undefined}
            target={preview ? '_blank' : undefined}
            ariaLabel={$LL.app.openBookmarkName({
              name: showDomains && sizeOf(entry) !== 'small'
                ? `${bookmarkTile.title} ${bookmarkTile.domain}`
                : bookmarkTile.title,
            })}
            onclick={(event) => {
              launch(event)
              if (!target.ok) {
                event.preventDefault()
                onblocked?.(bookmarkTile.url)
              }
            }}
            class='block size-full'
            dataTestId='tile-slot'
            dataTileId={entry.i}
            onresize={bookmarkTile.writable && onResizeTile
              ? size => onResizeTile(entry.i, size)
              : undefined}
          />
        {/if}
      </div>
    {/each}
    {#if placeholder.current}
      <div
        data-testid='grid-placeholder'
        class='
          pointer-events-none absolute z-0
          bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] outline
          outline-(--primary) outline-dashed
        '
        aria-hidden='true'
        style={placeholder.current.style}
      >
      </div>
    {/if}
    {#if !layout.length}
      <Empty.Root class='h-full'>
        <Empty.Header class={compactEmptyState ? 'gap-0.5' : undefined}>
          <Empty.Media variant='icon' class={compactEmptyState ? 'hidden' : undefined}>
            <Icon name='folder' class='size-5.5' />
          </Empty.Media>
          <Empty.Title class={compactEmptyState ? 'text-sm' : undefined}>
            {$LL.app.emptyFolderTitle()}
          </Empty.Title>
          {#if showEmptyDescription}
            <Empty.Description class={compactEmptyState ? 'line-clamp-2 text-xs' : undefined}>
              {$LL.app.emptyFolderDescription()}
            </Empty.Description>
          {/if}
        </Empty.Header>
        {#if group.writable}
          <Empty.Content>
            <Button
              variant='outline'
              size={compactEmptyState ? 'xs' : 'sm'}
              onclick={() => onAdd(group.id)}
            >
              <Icon name='addBookmark' />{$LL.app.addBookmark()}
            </Button>
          </Empty.Content>
        {/if}
      </Empty.Root>
    {/if}
  </div>
</section>
