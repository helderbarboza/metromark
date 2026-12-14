<script lang='ts'>
  import type { MenuItem } from '$lib/menus'
  import type { TileSize } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import MenuItems from '$lib/components/molecules/MenuItems.svelte'
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu'
  import { TILE_SIZES } from '$lib/layout'
  import { focusFirstMenuItem } from '$lib/menu-focus'
  import { cn } from '$lib/utils.js'

  interface Props {
    title: string
    /** Domain shown in the overflow menu heading, when known. */
    subtitle?: string
    size: TileSize
    writable: boolean
    /** Tile kind; folder tiles rename instead of editing and cannot be deleted. */
    kind?: 'bookmark' | 'folder'
    /** Presets the active view offers, smallest first. */
    sizes?: readonly TileSize[]
    /** Increments when a selection was made from the keyboard, so focus can move here. */
    focusRequest?: number
    /** Commands that stay off the app bar itself. */
    menuItems: MenuItem[]
    onresize: (size: TileSize) => void
    onedit: () => void
    /** Omit to hide the delete command (folder tiles cannot be deleted). */
    ondelete?: () => void
    onmove: () => void
    onclear: () => void
  }

  const {
    title,
    subtitle,
    size,
    writable,
    sizes = TILE_SIZES,
    kind = 'bookmark',
    focusRequest = 0,
    menuItems,
    onresize,
    onedit,
    ondelete,
    onmove,
    onclear,
  }: Props = $props()
  const iconButtonClass = 'flex size-(--target-min) items-center justify-center rounded-full'
    + ' bg-transparent text-(--muted-foreground) hover:bg-(--accent)'
    + ' hover:text-(--foreground) disabled:opacity-30'
  const sizeButtonClass = 'min-h-(--target-min) min-w-14 rounded-[3px] bg-transparent'
    + ' px-[11px] py-2 text-[11px] text-(--muted-foreground) capitalize hover:bg-(--accent)'
    + ' hover:text-(--foreground) max-[600px]:min-w-12 max-[600px]:px-2'

  let bar = $state<HTMLDivElement | null>(null)
  let menuContentEl = $state<HTMLDivElement | null>(null)
  // Selection commands sit on the far left; a keyboard selection
  // moves focus into the bar so the commands are reachable with Tab.
  $effect(() => {
    if (focusRequest > 0) {
      bar
        ?.querySelector<HTMLElement>('[data-initial-focus]')
        ?.focus({ preventScroll: true })
    }
  })

</script>

<div
  bind:this={bar}
  class='
    flex flex-wrap items-center justify-center gap-6 border-t border-(--border)
    bg-(--card) px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] shadow-(--shadow)
    max-[600px]:gap-2.5
  '
  role='toolbar'
  aria-label={$LL.app.actionsFor({ title })}
>
  <span class='flex max-w-37.5 items-center gap-2.25 truncate text-xs max-[600px]:hidden'>
    <span class='size-1.5 shrink-0 rounded-full bg-(--primary)'></span>{title}
  </span>
  <div class='flex gap-(--target-gap)'>
    <button
      class={iconButtonClass}
      data-initial-focus
      disabled={!writable}
      aria-label={kind === 'folder'
        ? $LL.appBar.renameSelectedFolder()
        : $LL.appBar.editSelectedBookmark()}
      onclick={onedit}
    >
      <Icon name='edit' size={15} />
    </button>
    <button
      class={iconButtonClass}
      disabled={!writable}
      aria-label={kind === 'folder'
        ? $LL.appBar.moveSelectedFolder()
        : $LL.appBar.moveSelectedBookmark()}
      onclick={onmove}
    >
      <Icon name='folderArrowRight' size={15} />
    </button>
    {#if ondelete}
      <button
        class={cn(iconButtonClass, 'hover:text-(--destructive)')}
        disabled={!writable}
        aria-label={$LL.appBar.deleteSelectedBookmark()}
        onclick={ondelete}
      >
        <Icon name='delete' size={15} />
      </button>
    {/if}
  </div>
  <div class='flex gap-0.75 border-l border-(--border) pl-3'>
    {#each sizes as preset (preset)}
      <button
        class={cn(sizeButtonClass, size === preset && 'bg-(--accent) text-(--foreground)')}
        aria-pressed={size === preset}
        aria-label={$LL.appBar.resizeSelectedTile({
          size: $LL.tileSizes[preset](),
        })}
        onclick={() => onresize(preset)}
      >
        {$LL.tileSizes[preset]()}
      </button>
    {/each}
  </div>
  <div class='flex gap-(--target-gap) border-l border-(--border) pl-3'>
    {#if menuItems.length > 0}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger class={iconButtonClass} aria-label={$LL.app.moreActionsFor({ title })}>
          <Icon name='more' size={16} />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          bind:ref={menuContentEl}
          aria-label={$LL.app.actionsFor({ title })}
          class='w-65'
          side='top'
          align='end'
          onOpenAutoFocus={event => focusFirstMenuItem(event, menuContentEl)}
        >
          <DropdownMenu.Label class='flex flex-col gap-1.5 border-b px-2.5 pt-2.5 pb-3 select-none'>
            <strong class='truncate text-xs font-semibold'>{title}</strong>
            {#if subtitle}
              <span class='truncate text-xs text-(--muted-foreground)'>{subtitle}</span>
            {/if}
          </DropdownMenu.Label>
          <MenuItems items={menuItems} variant='dropdown' />
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    {/if}
    <button class={iconButtonClass} aria-label={$LL.menus.clearSelection()} onclick={onclear}>
      <Icon name='close' size={16} />
    </button>
  </div>
</div>
