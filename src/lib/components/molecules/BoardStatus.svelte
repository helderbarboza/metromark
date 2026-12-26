<script lang='ts'>
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Empty from '$lib/components/ui/empty'

  interface Props {
    variant: 'error' | 'no-results' | 'no-folders'
    loadError?: string
    query?: string
    onclearsearch?: () => void
  }

  const { variant, loadError = '', query = '', onclearsearch }: Props = $props()
</script>

{#if variant === 'error'}
  <Empty.Root class='size-full min-h-60'>
    <Empty.Header>
      <Empty.Media variant='icon'>
        <Icon name='lock' class="size-5.5" />
      </Empty.Media>
      <Empty.Title role='heading' aria-level={2}>{$LL.status.reconnectingTitle()}</Empty.Title>
      <Empty.Description>{loadError}</Empty.Description>
    </Empty.Header>
    <Empty.Content>
      <Button variant='outline' size='sm' onclick={() => window.location.reload()}>
        {$LL.status.reloadPage()}
      </Button>
    </Empty.Content>
  </Empty.Root>
{:else if variant === 'no-results'}
  <Empty.Root class='size-full min-h-60'>
    <Empty.Header>
      <Empty.Media variant='icon'>
        <Icon name='searchBookmarks' class="size-5.5" />
      </Empty.Media>
      <Empty.Title role='heading' aria-level={2}>{$LL.search.noFavoritesFound()}</Empty.Title>
      <Empty.Description>{$LL.search.noFavoritesDetail({ query })}</Empty.Description>
    </Empty.Header>
    <Empty.Content>
      <Button variant='outline' size='sm' onclick={onclearsearch}>
        {$LL.search.clearSearch()}
      </Button>
    </Empty.Content>
  </Empty.Root>
{:else}
  <Empty.Root class='size-full min-h-60'>
    <Empty.Header>
      <Empty.Title role='heading' aria-level={2}>{$LL.status.noFoldersTitle()}</Empty.Title>
      <Empty.Description>{$LL.status.noFoldersDetail()}</Empty.Description>
    </Empty.Header>
  </Empty.Root>
{/if}
