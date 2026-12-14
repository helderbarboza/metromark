<script lang='ts'>
  import type { HTMLImgAttributes } from 'svelte/elements'
  import { icons } from '$lib/icons'
  import { cn } from '$lib/utils.js'
  import OfflineIcon from '@iconify/svelte/dist/OfflineIcon.svelte'

  interface Props extends HTMLImgAttributes {
    status: 'pending' | 'ready' | 'failed'
    src?: string
  }

  const {
    status,
    src,
    class: className = '',
    ...rest
  }: Props = $props()
</script>

<div class='grid'>
  {#if status === 'pending'}
    <div class={cn('col-start-1 row-start-1 animate-pulse rounded-full bg-current opacity-20', className)}></div>
  {:else if status === 'ready' && src}
    <img
      {src}
      alt=""
      decoding='async'
      aria-hidden='true'
      draggable='false'
      class={cn('col-start-1 row-start-1 [image-rendering:auto]', className)}
      {...rest}
    />
  {:else}
    <span class={cn('col-start-1 row-start-1 inline-flex', className)}>
      <OfflineIcon icon={icons.globe} aria-hidden='true' class={className} />
    </span>
  {/if}
</div>
