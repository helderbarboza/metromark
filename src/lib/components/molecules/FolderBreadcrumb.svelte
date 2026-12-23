<script lang='ts'>
  import type { TrailSegment } from '$lib/group-sequence'
  import LL from '$i18n/i18n-svelte'
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu'
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right'

  interface Props {
    segments: TrailSegment[]
    currentId: string
    onnavigate: (id: string) => void
  }

  const { segments, currentId, onnavigate }: Props = $props()
</script>

{#if segments.length}
  <nav aria-label={$LL.app.breadcrumbLabel()} class='min-w-0'>
    <ol
      class='
        flex h-9 min-w-0 scrollbar-none flex-nowrap items-stretch gap-0.5 overflow-x-auto
        whitespace-nowrap text-foreground
      '
    >
      {#each segments as segment, index (segment.id)}
        {@const isLast = index === segments.length - 1}
        <li class='flex h-full shrink-0 items-stretch'>
          {#if segment.id === currentId}
            <button
              type='button'
              aria-current='page'
              class='
                flex items-center rounded-sm bg-background/30 px-1.5 backdrop-blur-lg
                transition-colors outline-none
                group-focus-within/header:bg-background
                group-hover/header:bg-background
                hover:bg-muted hover:text-foreground
                focus-visible:ring-2 focus-visible:ring-ring/50
              '
              onclick={() => onnavigate(segment.id)}
            >
              {segment.title}
            </button>
          {:else if segment.navigable}
            <button
              type='button'
              class='
                flex items-center rounded-sm bg-background/30 px-1.5 backdrop-blur-lg
                transition-colors outline-none
                group-focus-within/header:bg-background
                group-hover/header:bg-background
                hover:bg-muted hover:text-foreground
                focus-visible:ring-2 focus-visible:ring-ring/50
              '
              onclick={() => onnavigate(segment.id)}
            >
              {segment.title}
            </button>
          {:else}
            <span
              class='
                flex items-center bg-background/30 px-1.5 text-muted-foreground
                backdrop-blur-lg transition-colors
                group-focus-within/header:bg-background
                group-hover/header:bg-background
              '
            >{segment.title}</span>
          {/if}
          {#if segment.options.length}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger
                class='
                  inline-flex h-full items-center justify-center rounded-sm
                  bg-background/30 px-1 backdrop-blur-lg
                  transition-[background-color,color,transform] outline-none
                  *:transition-transform
                  group-focus-within/header:bg-background
                  group-hover/header:bg-background
                  hover:bg-muted hover:text-foreground
                  focus-visible:ring-2 focus-visible:ring-ring/50
                  data-[state=open]:*:rotate-90
                '
                aria-label={$LL.app.showChildFolders({ title: segment.title })}
              >
                <ChevronRightIcon class='size-3.5' />
              </DropdownMenu.Trigger>
              <DropdownMenu.Content
                align='start'
                class='max-h-80 w-auto max-w-sm scrollbar-thin overflow-y-auto'
              >
                {#each segment.options as option (option.id)}
                  <DropdownMenu.Item onSelect={() => onnavigate(option.id)}>
                    {option.title}
                  </DropdownMenu.Item>
                {/each}
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          {:else if !isLast}
            <span class='flex items-center px-1 opacity-50' aria-hidden='true'>
              <ChevronRightIcon class='size-3.5' />
            </span>
          {/if}
        </li>
      {/each}
    </ol>
  </nav>
{/if}
