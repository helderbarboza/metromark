<script lang='ts'>
  import type { BackgroundPatch, MediaBackground } from '$lib/background-selection'
  import LL from '$i18n/i18n-svelte'
  import { isControlVisible } from '$lib/background-selection'
  import BaseColorMode from '$lib/components/molecules/BaseColorMode.svelte'
  import SettingsRow from '$lib/components/molecules/SettingsRow.svelte'
  import SettingsSlider from '$lib/components/molecules/SettingsSlider.svelte'
  import { Button } from '$lib/components/ui/button'
  import { Switch } from '$lib/components/ui/switch'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS, BACKGROUND_FIT_VALUES } from '$lib/config'

  type Fit = typeof BACKGROUND_FIT_VALUES[number]

  interface Props {
    background: MediaBackground
    busy: boolean
    reducedMotion: boolean
    onchange: (patch: BackgroundPatch) => void
    onreduceMotion: () => void
  }

  const { background, busy, reducedMotion, onchange, onreduceMotion }: Props = $props()

  const defaults = $derived(BACKGROUND_DEFAULTS[background.type])
  const idPrefix = $derived(`${background.type}-background`)
  const showFit = $derived(isControlVisible(background.type, 'fit'))
  const parallax = $derived(background.parallax ?? defaults.parallax)
  const zoomDisabled = $derived(busy || reducedMotion || !parallax)

  const fitLabels: Record<Fit, () => string> = {
    cover: () => $LL.settings.fitCover(),
    contain: () => $LL.settings.fitContain(),
    fill: () => $LL.settings.fitFill(),
  }
</script>

{#if showFit && 'fit' in background}
  <SettingsRow
    title={$LL.settings.fit()}
    helpText={$LL.settings.fitHelp()}
    controlId={`${background.type}-fit`}
    disabled={busy}
  >
    <ToggleGroup.Root
      type='single'
      id={`${background.type}-fit`}
      aria-labelledby={`${background.type}-fit-title`}
      aria-describedby={`${background.type}-fit-help`}
      value={background.fit ?? 'cover'}
      disabled={busy}
      onValueChange={(next) => {
        const fit = BACKGROUND_FIT_VALUES.find(candidate => candidate === next)
        if (fit)
          onchange({ fit })
      }}
    >
      {#each BACKGROUND_FIT_VALUES as fit (fit)}
        <ToggleGroup.Item value={fit} class='grow'>{fitLabels[fit]()}</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </SettingsRow>
{/if}

<BaseColorMode
  auto={background.auto ?? defaults.auto}
  color={background.color}
  busy={busy}
  {idPrefix}
  onchange={(auto, color) => onchange({ auto, color })}
/>

<SettingsSlider
  title={$LL.settings.opacity()}
  helpText={$LL.settings.opacityHelp()}
  controlId={`${background.type}-opacity`}
  disabled={busy}
  value={background.opacity ?? defaults.opacity}
  min={0}
  max={1}
  step={0.1}
  format={value => `${Math.round(value * 100)}%`}
  onchange={opacity => onchange({ opacity })}
/>

<SettingsRow
  title={$LL.settings.parallax()}
  helpText={reducedMotion
    ? $LL.settings.parallaxDisabledHelp()
    : $LL.settings.parallaxHelp()}
  controlId={`${background.type}-parallax`}
  disabled={busy || reducedMotion}
>
  <Switch
    id={`${background.type}-parallax`}
    aria-labelledby={`${background.type}-parallax-title`}
    aria-describedby={`${background.type}-parallax-help`}
    checked={parallax}
    disabled={busy || reducedMotion}
    onCheckedChange={value => onchange({ parallax: value })}
  />
</SettingsRow>

<SettingsSlider
  title={$LL.settings.parallaxZoom()}
  helpText={reducedMotion
    ? $LL.settings.parallaxDisabledHelp()
    : parallax
    ? $LL.settings.parallaxZoomHelp()
    : $LL.settings.turnOnParallax()}
  controlId={`${background.type}-parallax-zoom`}
  disabled={zoomDisabled}
  value={background.parallaxZoom ?? defaults.parallaxZoom}
  min={1}
  max={4}
  step={0.25}
  format={value => `${Number(value.toFixed(2))}x`}
  onchange={parallaxZoom => onchange({ parallaxZoom })}
/>

{#if reducedMotion}
  <div class='px-4 pb-3'>
    <Button
      variant='link'
      size='sm'
      class='h-auto p-0 text-xs'
      onclick={onreduceMotion}
    >
      {$LL.settings.reducedMotionLink()}
    </Button>
  </div>
{/if}
