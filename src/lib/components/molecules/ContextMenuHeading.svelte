<script lang='ts'>
  import * as ContextMenu from '$lib/components/ui/context-menu'

  interface Props {
    title: string
    subtitle?: string
  }

  const { title, subtitle }: Props = $props()
</script>

<ContextMenu.Label class='flex flex-col gap-1.5 border-b px-2.5 pt-2.5 pb-3 select-none'>
  <strong class='truncate text-xs font-semibold'>{title}</strong>
  {#if subtitle}
    <span class='truncate text-xs text-(--muted-foreground)'>{subtitle}</span>
  {/if}
</ContextMenu.Label>
