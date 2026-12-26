<script lang='ts'>
  import type { LayoutStager } from '$lib/layout-stager.svelte'
  import type { SmoothScroller } from '$lib/smooth-scroll.svelte'
  import type { GroupView, TileSize, TileView } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import GroupInsertionMonitor from '$lib/components/GroupInsertionMonitor.svelte'
  import BoardStatus from '$lib/components/molecules/BoardStatus.svelte'
  import GroupInsertionRail from '$lib/components/molecules/GroupInsertionRail.svelte'
  import MetroGroup from '$lib/components/organisms/MetroGroup.svelte'
  import { Scrollbar } from '$lib/components/ui/scroll-area'
  import { gridViewDef } from '$lib/layout'
  import { prefersReducedMotion } from '$lib/reduced-motion'
  import { getSnapshot } from '$lib/snapshot-context'
  import { cn } from '$lib/utils.js'
  import { SnapGridGroup } from '@snapgridjs/svelte'
  import { ScrollArea as ScrollAreaPrimitive } from 'bits-ui'
  import { tick } from 'svelte'

  export interface GroupInsertion {
    afterGroupId: string | null
    parentId: string
    index: number
  }

  interface Props {
    scroller: HTMLElement | null
    provisional?: boolean
    loadError: string
    normalizedQuery: string
    visibleGroups: GroupView[]
    currentGroupId: string | null
    insertions: GroupInsertion[]
    onInsertTile: (tileId: string, parentId: string, index: number) => void
    cell: number
    tiles: Record<string, TileView>
    layoutStager: LayoutStager
    smoothScroll: SmoothScroller
    preview: boolean
    query: string
    onClearSearch: () => void
    onDragStart: () => void
    onDragStop: () => void
    onSelect: (id: string, event: PointerEvent) => void
    onblocked?: (url: string) => void
    onActivateFolder: (id: string) => void
    onResizeTile: (id: string, size: TileSize) => void
    onRenameGroup: (id: string, title: string) => void
    onReorderGroup: (id: string, index: number) => void
    onAdd: (parentId: string) => void
    onBoardPointerDown: (event: PointerEvent) => void
  }

  let {
    scroller = $bindable(null),
    provisional = false,
    loadError,
    normalizedQuery,
    visibleGroups,
    currentGroupId,
    insertions,
    onInsertTile,
    cell,
    tiles,
    layoutStager,
    smoothScroll,
    preview,
    query,
    onClearSearch,
    onDragStart,
    onDragStop,
    onSelect,
    onblocked,
    onActivateFolder,
    onResizeTile,
    onRenameGroup,
    onReorderGroup,
    onAdd,
    onBoardPointerDown,
  }: Props = $props()

  const readSnapshot = getSnapshot()
  const snapshot = $derived(readSnapshot())
  const view = $derived(snapshot?.settings.gridView)
  const def = $derived(gridViewDef(view))
  const rows = $derived(def.rows)
  const leadingInsertion = $derived(insertions.find(item => item.afterGroupId === null))
  const reducedMotion = $derived(prefersReducedMotion.current)

  let containerEl = $state<HTMLDivElement | null>(null)
  let previousRect: DOMRect | null = null

  $effect.pre(() => {
    void view
    previousRect = containerEl?.getBoundingClientRect() ?? null
  })
  $effect(() => {
    void view
    const el = containerEl
    const from = previousRect
    if (!el || !from)
      return
    void tick().then(() => {
      const dy = from.top - el.getBoundingClientRect().top
      if (reducedMotion || dy === 0)
        return
      el.animate(
        [
          { transform: `translateY(${dy}px)` },
          { transform: 'translateY(0)' },
        ],
        { duration: 150, easing: 'ease-out' },
      )
    })
  })
</script>

<main
  class='contents'
  tabindex='-1'
  onpointerdown={onBoardPointerDown}
  aria-label={$LL.app.bookmarkBoard()}
  aria-busy={provisional}
>
  <ScrollAreaPrimitive.Root type='scroll' class='relative min-h-0 flex-1 outline-none select-none'>
    <ScrollAreaPrimitive.Viewport
      id='board'
      bind:ref={scroller}
      tabindex={-1}
      onscroll={smoothScroll.closeMenuOnBoardScroll}
      onwheel={smoothScroll.wheel}
      class='size-full outline-none'
    >

      <div
        class={cn('flex h-full flex-row', def.anchor === 'end'
          ? 'items-end'
          : 'items-center')}
        style:padding-bottom={def.anchor === 'end'
          ? `${def.inset ?? 0}px`
          : undefined}
      >
        {#if !snapshot}
          {#if loadError}
            <BoardStatus variant='error' {loadError} />
          {/if}
        {:else if normalizedQuery && !visibleGroups.length}
          <BoardStatus variant='no-results' {query} onclearsearch={onClearSearch} />
        {:else}
          <SnapGridGroup>
            <GroupInsertionMonitor onInsert={onInsertTile} />
            <div
              bind:this={containerEl}
              class='
                flex h-fit w-max items-end gap-9 px-40
                max-lg:gap-7 max-lg:px-9
                max-md:px-6
              '
            >
              {#each visibleGroups as group, index (group.id)}
                {@const insertion = insertions.find(item => item.afterGroupId === group.id)}
                {@const siblingGroups = visibleGroups
                  .filter(item => item.id !== group.id && item.parentId === group.parentId)
                  .length}
                <div class='relative flex-none'>
                  <MetroGroup
                    {group}
                    layout={layoutStager.draftLayouts[group.id] ?? group.layout}
                    tiles={tiles}
                    {cell}
                    {rows}
                    draggable={!normalizedQuery}
                    provisional={provisional}
                    showDomains={snapshot.settings.showDomains}
                    {preview}
                    header={normalizedQuery || group.id !== currentGroupId
                      ? 'title'
                      : 'none'}
                    editable={!normalizedQuery && !provisional}
                    reorderable={!normalizedQuery && !provisional}
                    {siblingGroups}
                    onLayoutChange={layoutStager.stage}
                    onDragStart={onDragStart}
                    onDragStop={onDragStop}
                    onSelect={onSelect}
                    {onblocked}
                    onActivateFolder={onActivateFolder}
                    onResizeTile={onResizeTile}
                    onRename={onRenameGroup}
                    onReorder={onReorderGroup}
                    {scroller}
                    onAutoScroll={delta => smoothScroll.scrollBy(delta)}
                    onAdd={onAdd}
                  />
                  {#if index === 0 && leadingInsertion}
                    {#key `leading:${leadingInsertion.parentId}:${leadingInsertion.index}`}
                      <GroupInsertionRail
                        side='before'
                        parentId={leadingInsertion.parentId}
                        index={leadingInsertion.index}
                      />
                    {/key}
                  {/if}
                  {#if insertion}
                    {#key `${insertion.parentId}:${insertion.index}`}
                      <GroupInsertionRail
                        parentId={insertion.parentId}
                        index={insertion.index}
                      />
                    {/key}
                  {/if}
                </div>
              {/each}
              {#if !visibleGroups.length && !normalizedQuery}
                <BoardStatus variant='no-folders' />
              {/if}
            </div>
          </SnapGridGroup>
        {/if}
      </div>
    </ScrollAreaPrimitive.Viewport>
    <Scrollbar
      orientation='horizontal'
      class='
        *:data-scroll-area-thumb:rounded-none *:data-scroll-area-thumb:bg-foreground/30
        *:data-scroll-area-thumb:backdrop-blur-lg
      '
    />
  </ScrollAreaPrimitive.Root>
</main>
