<script lang='ts'>
  import type { CommonTileProps } from '$lib/components/tile-props'
  import type { Box, Rect } from '$lib/folder-tile-layout'
  import type { FolderTileView, PreviewCell } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import FaviconImage from '$lib/components/molecules/FaviconImage.svelte'
  import TileShell from '$lib/components/molecules/TileShell.svelte'
  import { tileVariants } from '$lib/components/tile-variants'
  import { APPEARANCE_DEFAULTS, SETTINGS_DEFAULTS } from '$lib/config'
  import { FOLDER_COLUMNS, FOLDER_PREVIEW, FOLDER_ROWS } from '$lib/folder-preview'
  import { gridPlacements, layoutPlacements, titleRect, ZERO_RECT } from '$lib/folder-tile-layout'
  import { resolveTileColors } from '$lib/theme-colors'
  import { flip3d } from '$lib/transition'
  import { cn } from '$lib/utils.js'
  import { getWorkspace, hasWorkspace } from '$lib/workspace-context'
  import { mode, theme } from 'mode-watcher'
  import { onDestroy, untrack } from 'svelte'
  import { expoOut } from 'svelte/easing'
  import { Tween } from 'svelte/motion'
  import { SvelteMap } from 'svelte/reactivity'

  interface Props extends CommonTileProps {
    tile: FolderTileView
  }

  const {
    tile,
    size,
    selected = false,
    revealed = false,
    tileBackground = false,
    dataTestId = 'folder-tile',
    ...rest
  }: Props = $props()

  const MOTION_MS = 300
  const STAGGER_RATIO = 0.2
  const MAX_STAGGER_STEPS = 15
  const SETTLE_RATIO = 0.1
  const TITLE_DELAY_RATIO = 0.5

  const readWorkspace = hasWorkspace()
    ? getWorkspace()
    : undefined
  const reducedMotion = $derived(
    readWorkspace?.().reducedMotion ?? SETTINGS_DEFAULTS.reducedMotion,
  )

  const motionDuration = $derived(reducedMotion ? 0 : MOTION_MS)
  const staggerWindow = $derived(motionDuration * STAGGER_RATIO)
  const settleMs = $derived(motionDuration * SETTLE_RATIO)

  const stagger = (order: number) =>
    Math.min(order / MAX_STAGGER_STEPS, 1) * staggerWindow

  const diagonalOrder = (index: number, cols: number) =>
    Math.floor(index / cols) + (index % cols)

  const ui = $derived(tileVariants({
    size,
    selected,
    revealed,
    tileBackground,
  }))

  const cols = $derived(Math.max(1, FOLDER_COLUMNS[size]))
  const iconRows = $derived(FOLDER_ROWS[size] - (size === 'small'
    ? 0
    : 1))
  const hasTitle = $derived(size !== 'small')

  let container: HTMLDivElement | undefined = $state()
  let box: Box = $state({ width: 0, height: 0 })
  const measured = $derived(box.width > 0 && box.height > 0)

  $effect(() => {
    const el = container
    if (!el)
      return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (!entry)
        return
      const { width, height } = entry.contentRect
      if (box.width !== width || box.height !== height)
        box = { width, height }
    })
    observer.observe(el)
    return () => observer.disconnect()
  })

  type BaseSlot = { key: string }
  interface BlankSlot extends BaseSlot { kind: 'blank' }
  interface FolderSlot extends BaseSlot { kind: 'folder', cell: PreviewCell }
  interface BookmarkSlot extends BaseSlot {
    kind: 'bookmark'
    cell: PreviewCell
    bg: string
    tint: string
  }
  type Slot = BlankSlot | FolderSlot | BookmarkSlot

  const cells = $derived.by((): Slot[] => {
    void mode.current
    void theme.current
    return Array.from({ length: FOLDER_PREVIEW[size] }, (_, index) => {
      const cell = tile.preview[index]
      if (!cell)
        return { key: `blank_${index}`, kind: 'blank' } satisfies BlankSlot

      if (cell.kind === 'folder')
        return { key: `folder_${cell.id}`, kind: 'folder', cell } satisfies FolderSlot

      const colorIndex = cell.colorIndex ?? APPEARANCE_DEFAULTS.colorIndex
      const colors = resolveTileColors({ colorIndex, color: cell.color })
      return {
        key: `bookmark_${cell.id}`,
        kind: 'bookmark',
        cell,
        bg: colors.bg,
        tint: colors.fg === 1
          ? '#ffffff'
          : '#000000',
      } satisfies BookmarkSlot
    })
  })

  const cellKeys = $derived(cells.map(c => c.key))

  const structureKey = $derived(`${size}|${cellKeys.join(',')}`)

  interface Shown {
    key: string
    cells: Slot[]
    keys: string[]
    cols: number
    iconRows: number
    hasTitle: boolean
    box: Box
  }
  let shown = $state.raw<Shown | null>(null)

  function commit(): void {
    shown = {
      key: structureKey,
      cells,
      keys: cellKeys,
      cols,
      iconRows,
      hasTitle,
      box,
    }
  }

  const rects = $derived(shown
    ? layoutPlacements(
      gridPlacements(shown.keys, shown.cols),
      { box: shown.box, cols: shown.cols, iconRows: shown.iconRows },
    )
    : new SvelteMap<string, Rect>())
  const title = $derived(shown
    ? titleRect({ box: shown.box, cols: shown.cols, iconRows: shown.iconRows })
    : ZERO_RECT)

  function rectOf(key: string): Rect {
    return rects.get(key) ?? ZERO_RECT
  }

  let previousKeys = new Set<string>()

  const enterOrder = $derived.by(() => {
    const order = new SvelteMap<string, number>()
    if (!shown)
      return order
    for (const [index, cell] of shown.cells.entries()) {
      if (!previousKeys.has(cell.key))
        order.set(cell.key, diagonalOrder(index, shown.cols))
    }
    return order
  })

  $effect(() => {
    if (shown)
      previousKeys = new Set(shown.keys)
  })

  let pendingCommit = 0
  let pendingDeadline = 0

  function clearPending(): void {
    if (pendingCommit)
      clearTimeout(pendingCommit)
    pendingCommit = 0
    pendingDeadline = 0
  }

  $effect(() => {
    if (!measured) {
      clearPending()
      return
    }
    const key = structureKey
    const liveCells = cells
    const liveBox = box
    untrack(() => {
      if (shown === null) {
        commit()
        return
      }
      if (shown.key === key) {
        clearPending()
        shown = { ...shown, cells: liveCells, box: liveBox }
        return
      }
      if (settleMs === 0) {
        clearPending()
        commit()
        return
      }
      const now = performance.now()
      if (!pendingDeadline)
        pendingDeadline = now + settleMs
      clearTimeout(pendingCommit)
      pendingCommit = window.setTimeout(() => {
        pendingCommit = 0
        pendingDeadline = 0
        commit()
      }, Math.max(0, pendingDeadline - now))
    })
  })

  const tweens = new SvelteMap<string, Tween<Rect>>()

  function boxOf(key: string, fallback: Rect): Rect {
    const tween = tweens.get(key)
    return tween ? tween.current : fallback
  }

  onDestroy(() => {
    clearPending()
    for (const tween of tweens.values())
      void tween.set(tween.target, { duration: 0 })
    tweens.clear()
  })

  let lastStructure = ''
  let settleUntil = 0

  $effect(() => {
    if (!shown)
      return
    const structural = shown.key !== lastStructure
    lastStructure = shown.key

    const now = performance.now()
    if (structural)
      settleUntil = now + motionDuration
    const remaining = Math.max(0, settleUntil - now)
    const duration = structural ? motionDuration : remaining

    const targets = new SvelteMap<string, Rect>(rects)
    if (shown.hasTitle)
      targets.set('title', title)

    const shownCols = shown.cols
    const waveOrder = new SvelteMap(
      shown.keys.map((key, index) => [
        key,
        diagonalOrder(index, shownCols),
      ] as const),
    )

    untrack(() => {
      for (const [key, rect] of targets) {
        const delay = structural
          ? stagger(waveOrder.get(key) ?? 0)
          : 0
        let tween = tweens.get(key)
        if (!tween) {
          tween = new Tween<Rect>({ ...rect }, { duration, easing: expoOut })
          tweens.set(key, tween)
        }
        void tween.set({ ...rect }, { duration, easing: expoOut, delay })
      }

      for (const key of [
        ...tweens.keys(),
      ]) {
        if (!targets.has(key))
          tweens.delete(key)
      }
    })
  })
</script>

<TileShell
  {...rest}
  {tile}
  {size}
  {selected}
  {revealed}
  {tileBackground}
  backgroundRegion={false}
  dataTestId={dataTestId}
  defaultLabel={$LL.app.folderTileSummary({ title: tile.title })}
  resizeNoun={$LL.app.resizeNounFolderTile()}
>
  {#snippet content()}
    <div
      bind:this={container}
      class='relative h-full overflow-hidden'
      aria-hidden='true'
    >
      {#if measured && shown}

        {#if shown.hasTitle}
          {@const titlePos = boxOf('title', title)}
          <div
            class='absolute top-0 left-0'
            data-preview-title=''
            data-background-region=''
            style:transform={`translate(${titlePos.x}px, ${titlePos.y}px)`}
            style:width={`${titlePos.w}px`}
            style:height={`${titlePos.h}px`}
          >
            <div
              class={cn(ui.background(), 'flex size-full items-end justify-start')}
              in:flip3d={{
                hinge: 'top',
                duration: motionDuration,
                delay: motionDuration * TITLE_DELAY_RATIO,
                easing: expoOut,
              }}
              out:flip3d={{
                hinge: 'top',
                duration: motionDuration,
              }}
            >
              <div class='min-h-0 w-full text-left'>
                <div class={cn(ui.label(), 'min-w-0 flex-1')}>
                  <span class={cn(ui.title(), 'block w-full min-w-0 truncate')}>{tile.title}</span>
                </div>
              </div>
            </div>
          </div>
        {/if}
        {#each shown.cells as cell (cell.key)}
          {@const enterDelay = stagger(enterOrder.get(cell.key) ?? 0)}
          {@const pos = boxOf(cell.key, rectOf(cell.key))}
          <div
            class='absolute top-0 left-0'
            data-preview-cell={cell.key}
            data-background-region=''
            style:transform={`translate(${pos.x}px, ${pos.y}px)`}
            style:width={`${pos.w}px`}
            style:height={`${pos.h}px`}
          >
            <div
              class='size-full'
              in:flip3d={{
                hinge: 'top',
                duration: motionDuration,
                delay: enterDelay,
                perspective: 200,
              }}
              out:flip3d={{
                hinge: 'top',
                duration: motionDuration,
              }}
            >
              {#if cell.kind === 'blank'}
                <div class={tileBackground ? 'size-full' : 'size-full bg-(--tile-bg)'}></div>
              {:else if cell.kind === 'folder'}
                <div
                  class={cn(
                    'flex size-full items-center justify-center',
                    !tileBackground && 'bg-(--tile-bg)',
                  )}
                  style:color={tileBackground ? '#ffffff' : undefined}
                >
                  <Icon name='folder' class='size-[55%]' />
                </div>
              {:else}
                <div
                  class='@container flex size-full items-center justify-center'
                  style:background={tileBackground ? undefined : cell.bg}
                  style:color={tileBackground ? '#ffffff' : cell.tint}
                >
                  <FaviconImage
                    pageUrl={cell.cell.url ?? ''}
                    tint={tileBackground ? '#ffffff' : cell.tint}
                    class='size-[55cqw]'
                  />
                </div>
              {/if}
            </div>
          </div>
        {/each}

      {/if}
    </div>
  {/snippet}
</TileShell>
