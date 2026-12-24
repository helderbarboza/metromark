<script lang='ts'>
  import type { YoutubeBackgroundSettings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Field from '$lib/components/ui/field'
  import { Input } from '$lib/components/ui/input'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS, PLAYLIST_ORDER_VALUES } from '$lib/config'
  import { getT } from '$lib/locale'
  import { settingsRowClass } from '$lib/settings-field'
  import { parseYouTubeBackgroundTarget, validateYoutubeUrl } from '$lib/youtube'

  interface Props {
    background: YoutubeBackgroundSettings
    busy: boolean
    onchange: (patch: Partial<YoutubeBackgroundSettings>) => void
  }

  const { background, busy, onchange }: Props = $props()

  const initialUrl = () => background.url ?? ''
  let urlDraft = $state(initialUrl())
  let urlDirty = $state(false)
  let urlError = $state('')

  $effect(() => {
    if (!urlDirty)
      urlDraft = background.url ?? ''
  })

  const isPlaylist = $derived(
    parseYouTubeBackgroundTarget(background.url ?? '')?.kind === 'playlist',
  )

  function applyUrl() {
    urlError = ''
    let validated: string
    try {
      validated = validateYoutubeUrl(urlDraft)
    }
    catch (error) {
      urlError = error instanceof Error
        ? error.message
        : getT().backgroundErrors.addressNotValid()
      return
    }
    onchange({ url: validated })
    urlDirty = false
  }
</script>

<div class='py-3'>
  <Field.Field class={`${settingsRowClass} mt-1 gap-2`}>
    <Field.Label
      for='youtube-url'
      class='block text-xs font-semibold tracking-widest text-(--muted-foreground)'
    >
      {$LL.settings.background.youtube.url()}
    </Field.Label>
    <div class='flex items-center gap-2'>
      <Input
        id='youtube-url'
        type='text'
        inputmode='url'
        placeholder={$LL.settings.background.youtube.urlPlaceholder()}
        class='min-w-0 flex-1 text-sm'
        value={urlDraft}
        disabled={busy}
        aria-invalid={urlError !== ''
          ? 'true'
          : undefined}
        aria-describedby={urlError !== ''
          ? 'youtube-url-help youtube-url-error'
          : 'youtube-url-help'}
        oninput={(event) => {
          urlDraft = event.currentTarget.value
          urlDirty = true
          urlError = ''
        }}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            applyUrl()
          }
        }}
      />
      <Button
        variant='default'
        size='sm'
        class='h-9 px-4'
        disabled={busy}
        onclick={applyUrl}
      >
        {$LL.settings.common.apply()}
      </Button>
    </div>
    <Field.Description id='youtube-url-help' class='text-xs text-(--muted-foreground)'>
      {$LL.settings.background.youtube.addressHelp()}
    </Field.Description>
    {#if urlError !== ''}
      <Field.Error id='youtube-url-error' class='text-xs text-(--destructive)'>
        {urlError}
      </Field.Error>
    {/if}
  </Field.Field>
</div>

{#if isPlaylist}
  <Field.Field orientation='responsive' class={settingsRowClass}>
    <Field.Content>
      <Field.Title id='youtube-playlist-order-title'>
        {$LL.settings.background.playback.playlistOrder.label()}
      </Field.Title>
      <Field.Description id='youtube-playlist-order-help'>
        {$LL.settings.background.playback.playlistOrder.help()}
      </Field.Description>
    </Field.Content>
    <ToggleGroup.Root
      type='single'
      id='youtube-playlist-order'
      aria-labelledby='youtube-playlist-order-title'
      aria-describedby='youtube-playlist-order-help'
      value={background.playlistOrder ?? BACKGROUND_DEFAULTS.youtube.playlistOrder}
      disabled={busy}
      onValueChange={(next) => {
        const order = PLAYLIST_ORDER_VALUES.find(candidate => candidate === next)
        if (order)
          onchange({ playlistOrder: order })
      }}
    >
      <ToggleGroup.Item value='shuffle' class='grow'>
        {$LL.settings.background.playback.playlistOrder.shuffle()}
      </ToggleGroup.Item>
      <ToggleGroup.Item value='sequential' class='grow'>
        {$LL.settings.background.playback.playlistOrder.inOrder()}
      </ToggleGroup.Item>
    </ToggleGroup.Root>
  </Field.Field>
{/if}
