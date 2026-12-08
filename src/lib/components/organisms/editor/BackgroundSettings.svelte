<script lang='ts'>
  // Container for the Background tab. It owns settings context and the
  // in-session selection cache; every section below is presentational.

  import type {
    AnimatedBackground,
    BackgroundCache,
    BackgroundPatch,
    BackgroundType,
    MediaBackground,
  } from '$lib/background-selection'
  import LL from '$i18n/i18n-svelte'
  import {
    mergeBackgroundSelection,
    patchBackground,
    rememberBackground,
  } from '$lib/background-selection'
  import CollapsibleSection from '$lib/components/molecules/CollapsibleSection.svelte'
  import { getSettingsContext } from '$lib/settings-context'
  import { shaderBenchmark } from '$lib/shaders/benchmark.svelte'
  import BackgroundDisplay from './background/BackgroundDisplay.svelte'
  import BackgroundPlacement from './background/BackgroundPlacement.svelte'
  import BackgroundPlayback from './background/BackgroundPlayback.svelte'
  import BackgroundTypePicker from './background/BackgroundTypePicker.svelte'
  import ColorSource from './background/ColorSource.svelte'
  import ImageSource from './background/ImageSource.svelte'
  import ShaderBenchmarkPanel from './background/ShaderBenchmarkPanel.svelte'
  import ShaderSource from './background/ShaderSource.svelte'
  import ShaderStatus from './background/ShaderStatus.svelte'
  import YoutubeSource from './background/YoutubeSource.svelte'

  const ctx = getSettingsContext()
  const settings = $derived(ctx().settings)
  const busy = $derived(ctx().busy)
  const reducedMotion = $derived(settings.reducedMotion)
  const type = $derived(settings.background.type)

  let cache = $state<BackgroundCache>({})

  const mediaBackground = $derived.by((): MediaBackground | undefined => {
    const background = settings.background
    if (background.type === 'image'
      || background.type === 'shader'
      || background.type === 'youtube') {
      return background
    }
    return undefined
  })
  const animatedBackground = $derived.by((): AnimatedBackground | undefined => {
    const background = settings.background
    if (background.type === 'shader' || background.type === 'youtube')
      return background
    return undefined
  })
  const hasMedia = $derived(
    settings.background.type === 'color'
      ? false
      : settings.background.type === 'image' || settings.background.type === 'youtube'
      ? settings.background.url !== ''
      : true,
  )

  function update(patch: BackgroundPatch) {
    ctx().update({
      background: patchBackground(settings.background, patch),
    })
  }

  function selectBackground(next: BackgroundType) {
    if (next === type)
      return
    const updated = rememberBackground(settings.background, cache)
    cache = updated
    ctx().update({
      background: mergeBackgroundSelection(settings.background, next, updated),
    })
  }

  function focusMotion() {
    ctx().focusTab('general')
  }

  function focusPerformance() {
    ctx().focusTab('advanced')
  }
</script>

<BackgroundPlacement
  value={settings.backgroundMode}
  {busy}
  onchange={backgroundMode => ctx().update({ backgroundMode })}
/>

<BackgroundTypePicker value={type} {busy} onchange={selectBackground} />

<CollapsibleSection
  open={true}
  title={$LL.settings.source()}
  helpText={$LL.settings.sourceHelp()}
  icon='imageAdd'
>
  {#if settings.background.type === 'color'}
    <ColorSource
      auto={settings.background.auto !== false}
      color={settings.background.color}
      {busy}
      onchange={(auto, color) => update({ auto, color })}
    />
  {:else if mediaBackground?.type === 'image'}
    <ImageSource background={mediaBackground} {busy} onchange={update} />
  {:else if mediaBackground?.type === 'shader'}
    <ShaderSource
      background={mediaBackground}
      {busy}
      {reducedMotion}
      benchmarkRunning={shaderBenchmark.running}
      resultFor={id => shaderBenchmark.resultFor(id)}
      onchange={update}
    />
    <ShaderBenchmarkPanel {busy} />
    <ShaderStatus {reducedMotion} onmanage={focusPerformance} />
  {:else if mediaBackground?.type === 'youtube'}
    <YoutubeSource background={mediaBackground} {busy} onchange={update} />
  {/if}
</CollapsibleSection>

{#if mediaBackground && hasMedia}
  <CollapsibleSection
    open={true}
    title={$LL.settings.display()}
    helpText={$LL.settings.displayHelp()}
    icon='paintBrush'
  >
    <BackgroundDisplay
      background={mediaBackground}
      {busy}
      {reducedMotion}
      onchange={update}
      onreduceMotion={focusMotion}
    />
  </CollapsibleSection>
{/if}

{#if animatedBackground && hasMedia}
  <CollapsibleSection
    open={true}
    title={$LL.settings.playback()}
    helpText={$LL.settings.playbackHelp()}
    icon='pause'
  >
    <BackgroundPlayback background={animatedBackground} {busy} onchange={update} />
  </CollapsibleSection>
{/if}
