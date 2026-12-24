<script lang='ts'>
  import type { BackgroundPatch, MediaBackground } from '$lib/background-selection'
  import LL from '$i18n/i18n-svelte'
  import { isControlVisible } from '$lib/background-selection'
  import BaseColorMode from '$lib/components/molecules/BaseColorMode.svelte'
  import * as Field from '$lib/components/ui/field'
  import { Slider } from '$lib/components/ui/slider'
  import { Switch } from '$lib/components/ui/switch'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS, BACKGROUND_FIT_VALUES } from '$lib/config'
  import { settingsRowClass } from '$lib/settings-field'
  import { createSliderCommit } from '$lib/slider-commit.svelte'

  type Fit = typeof BACKGROUND_FIT_VALUES[number]

  interface Props {
    background: MediaBackground
    busy: boolean
    reducedMotion: boolean
    onchange: (patch: BackgroundPatch) => void
  }

  const { background, busy, reducedMotion, onchange }: Props = $props()

  const defaults = $derived(BACKGROUND_DEFAULTS[background.type])
  const idPrefix = $derived(`${background.type}-background`)
  const showFit = $derived(isControlVisible(background.type, 'fit'))
  const parallax = $derived(background.parallax ?? defaults.parallax)
  const zoomDisabled = $derived(busy || reducedMotion || !parallax)

  const fitLabels: Record<Fit, () => string> = {
    cover: () => $LL.settings.background.display.fit.cover(),
    contain: () => $LL.settings.background.display.fit.contain(),
    fill: () => $LL.settings.background.display.fit.fill(),
  }

  const opacity = createSliderCommit({
    value: () => background.opacity ?? defaults.opacity,
    onchange: value => onchange({ opacity: value }),
  })

  const parallaxZoom = createSliderCommit({
    value: () => background.parallaxZoom ?? defaults.parallaxZoom,
    onchange: value => onchange({ parallaxZoom: value }),
  })
</script>

{#if showFit && 'fit' in background}
  <Field.Field orientation='horizontal' class={settingsRowClass}>
    <Field.Content>
      <Field.Title id={`${background.type}-fit-title`}>
        {$LL.settings.background.display.fit.label()}
      </Field.Title>
      <Field.Description id={`${background.type}-fit-help`}>
        {$LL.settings.background.display.fit.help()}
      </Field.Description>
    </Field.Content>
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
  </Field.Field>
{/if}

<BaseColorMode
  auto={background.auto ?? defaults.auto}
  color={background.color}
  busy={busy}
  {idPrefix}
  onchange={(auto, color) => onchange({ auto, color })}
/>

<Field.Field orientation='horizontal' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id={`${background.type}-opacity-title`}>
      {$LL.settings.background.display.opacity.label()}
    </Field.Title>
    <Field.Description id={`${background.type}-opacity-help`}>
      {$LL.settings.background.display.opacity.help()}
    </Field.Description>
  </Field.Content>
  <div class='flex items-center gap-3'>
    <span class='w-10 text-right text-sm tabular-nums'>
      {Math.round(opacity.draft * 100)}%
    </span>
    <div class='flex w-32 flex-col gap-1'>
      <Slider
        id={`${background.type}-opacity`}
        aria-labelledby={`${background.type}-opacity-title`}
        aria-describedby={`${background.type}-opacity-help`}
        class='w-full'
        type='single'
        value={opacity.draft}
        min={0}
        max={1}
        step={0.1}
        disabled={busy}
        onValueChange={opacity.change}
        onValueCommit={opacity.finish}
      />
      <div class='flex justify-between text-xs text-(--muted-foreground)' aria-hidden='true'>
        <span>0%</span>
        <span>100%</span>
      </div>
    </div>
  </div>
</Field.Field>

<Field.Field orientation='horizontal' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id={`${background.type}-parallax-title`}>
      {$LL.settings.background.display.parallax.label()}
    </Field.Title>
    <Field.Description id={`${background.type}-parallax-help`}>
      {reducedMotion
        ? $LL.settings.background.display.parallax.disabledHelp()
        : $LL.settings.background.display.parallax.help()}
    </Field.Description>
  </Field.Content>
  <Switch
    id={`${background.type}-parallax`}
    aria-labelledby={`${background.type}-parallax-title`}
    aria-describedby={`${background.type}-parallax-help`}
    checked={parallax}
    disabled={busy || reducedMotion}
    onCheckedChange={value => onchange({ parallax: value })}
  />
</Field.Field>

<Field.Field orientation='horizontal' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id={`${background.type}-parallax-zoom-title`}>
      {$LL.settings.background.display.parallax.zoom()}
    </Field.Title>
    <Field.Description id={`${background.type}-parallax-zoom-help`}>
      {reducedMotion
        ? $LL.settings.background.display.parallax.disabledHelp()
        : parallax
        ? $LL.settings.background.display.parallax.zoomHelp()
        : $LL.settings.background.display.parallax.turnOn()}
    </Field.Description>
  </Field.Content>
  <div class='flex items-center gap-3'>
    <span class='w-10 text-right text-sm tabular-nums'>
      {Number(parallaxZoom.draft.toFixed(2))}x
    </span>
    <div class='flex w-32 flex-col gap-1'>
      <Slider
        id={`${background.type}-parallax-zoom`}
        aria-labelledby={`${background.type}-parallax-zoom-title`}
        aria-describedby={`${background.type}-parallax-zoom-help`}
        class='w-full'
        type='single'
        value={parallaxZoom.draft}
        min={1}
        max={4}
        step={0.25}
        disabled={zoomDisabled}
        onValueChange={parallaxZoom.change}
        onValueCommit={parallaxZoom.finish}
      />
      <div class='flex justify-between text-xs text-(--muted-foreground)' aria-hidden='true'>
        <span>1x</span>
        <span>4x</span>
      </div>
    </div>
  </div>
</Field.Field>
