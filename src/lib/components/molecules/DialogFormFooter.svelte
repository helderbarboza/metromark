<script lang='ts'>
  import type { Snippet } from 'svelte'
  import LL from '$i18n/i18n-svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Dialog from '$lib/components/ui/dialog'

  interface Props {
    busy: boolean
    disabled?: boolean
    oncancel: () => void
    children: Snippet
  }

  const { busy, disabled = false, oncancel, children }: Props = $props()
</script>

<Dialog.Footer>
  <Button type='button' onclick={oncancel}>{$LL.dialogs.cancel()}</Button>
  <Button
    variant='default'
    type='submit'
    disabled={busy || disabled}
  >
    {#if busy}
      {$LL.dialogs.saving()}
    {:else}
      {@render children()}
    {/if}
  </Button>
</Dialog.Footer>
