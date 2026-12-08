<script lang='ts'>
  import type { AnimatedBackground, BackgroundPatch } from '$lib/background-selection'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import SettingsRow from '$lib/components/molecules/SettingsRow.svelte'
  import SettingsSlider from '$lib/components/molecules/SettingsSlider.svelte'
  import { Button } from '$lib/components/ui/button'
  import { Switch } from '$lib/components/ui/switch'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS, PLAYBACK_RATE_VALUES } from '$lib/config'

  interface Props {
    background: AnimatedBackground
    busy: boolean
    onchange: (patch: BackgroundPatch) => void
  }

  const { background, busy, onchange }: Props = $props()

  const paused = $derived(
    'paused' in background
      ? (background.paused ?? false)
      : false,
  )
</script>

{#snippet resetSpeed()}
  <Button
    variant='ghost'
    size='icon-xs'
    aria-label={$LL.settings.resetSpeed()}
    onclick={() => onchange({ speed: BACKGROUND_DEFAULTS.shader.speed })}
  >
    <Icon name='arrowReset' size={14} />
  </Button>
{/snippet}

<SettingsRow
  title={$LL.settings.pauseAnimatedBackground()}
  helpText={$LL.settings.pauseAnimatedBackgroundHelp()}
  controlId={`${background.type}-paused`}
  disabled={busy}
>
  <Switch
    id={`${background.type}-paused`}
    aria-labelledby={`${background.type}-paused-title`}
    aria-describedby={`${background.type}-paused-help`}
    checked={paused}
    disabled={busy}
    onCheckedChange={value => onchange({ paused: value })}
  />
</SettingsRow>

{#if background.type === 'shader'}
  <SettingsSlider
    title={$LL.settings.shaderSpeed()}
    helpText={$LL.settings.shaderSpeedHelp()}
    controlId='shader-speed'
    disabled={busy}
    value={background.speed ?? BACKGROUND_DEFAULTS.shader.speed}
    min={0.1}
    max={4}
    step={0.1}
    format={value => `${value.toFixed(1)}x`}
    extra={resetSpeed}
    onchange={speed => onchange({ speed })}
  />
{:else}
  <SettingsRow
    title={$LL.settings.playbackSpeed()}
    helpText={$LL.settings.playbackSpeedHelp()}
    controlId='youtube-speed'
    disabled={busy}
  >
    <ToggleGroup.Root
      type='single'
      id='youtube-speed'
      aria-labelledby='youtube-speed-title'
      aria-describedby='youtube-speed-help'
      value={String(background.playbackRate ?? BACKGROUND_DEFAULTS.youtube.playbackRate)}
      disabled={busy}
      onValueChange={(next) => {
        const rate = PLAYBACK_RATE_VALUES.find(candidate => String(candidate) === next)
        if (rate !== undefined)
          onchange({ playbackRate: rate })
      }}
    >
      {#each PLAYBACK_RATE_VALUES as rate (rate)}
        <ToggleGroup.Item value={String(rate)} class='grow'>{rate}x</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </SettingsRow>
{/if}
