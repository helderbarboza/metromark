<script lang='ts'>
  import type { BackgroundPatch } from '$lib/background-selection'
  import type { Settings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import CollapsibleSection from '$lib/components/molecules/CollapsibleSection.svelte'
  import SettingsCard from '$lib/components/molecules/SettingsCard.svelte'
  import SettingsRow from '$lib/components/molecules/SettingsRow.svelte'
  import SettingsSlider from '$lib/components/molecules/SettingsSlider.svelte'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS } from '$lib/config'
  import { shaderMetrics } from '$lib/shaders/metrics.svelte'
  import { levelFps, levelFrame, levelWorst } from '$lib/shaders/quality'

  interface Props {
    background: Settings['background']
    busy: boolean
    onchange: (patch: BackgroundPatch) => void
  }

  const { background, busy, onchange }: Props = $props()

  const shader = $derived(background.type === 'shader'
    ? background
    : undefined)
  const quality = $derived(shader?.quality ?? BACKGROUND_DEFAULTS.shader.quality)
  const targetFps = $derived(shader?.targetFps ?? BACKGROUND_DEFAULTS.shader.targetFps)
  const renderScale = $derived(shader?.renderScale ?? BACKGROUND_DEFAULTS.shader.renderScale)
</script>

{#if background.type !== 'shader'}
  <p class='px-4 pt-3 text-xs text-(--muted-foreground)'>
    {$LL.settings.appliesToShader()}
  </p>
{/if}

<CollapsibleSection
  icon='gauge'
  title={$LL.settings.shaderOptions()}
>
  <SettingsRow
    title={$LL.settings.performancePriority()}
    helpText={$LL.settings.performancePriorityHelp()}
    controlId='shader-quality'
    disabled={busy}
  >
    <ToggleGroup.Root
      type='single'
      id='shader-quality'
      aria-labelledby='shader-quality-title'
      aria-describedby='shader-quality-help'
      value={quality}
      disabled={busy}
      onValueChange={(next) => {
        if (next === 'motion' || next === 'detail')
          onchange({ quality: next })
      }}
    >
      <ToggleGroup.Item value='motion' class='grow'>{$LL.settings.frameRate()}</ToggleGroup.Item>
      <ToggleGroup.Item value='detail' class='grow'>{$LL.settings.resolution()}</ToggleGroup.Item>
    </ToggleGroup.Root>
  </SettingsRow>

  <SettingsRow
    title={$LL.settings.maximumFps()}
    helpText={$LL.settings.maximumFpsHelp()}
    controlId='shader-fps'
    disabled={busy}
  >
    <ToggleGroup.Root
      type='single'
      value={String(targetFps)}
      onValueChange={next => onchange({
        targetFps: Number(next),
      })}
      id='shader-fps'
      aria-labelledby='shader-fps-title'
      aria-describedby='shader-fps-help'
      disabled={busy}
    >
      {#each [15, 30, 60, 120, 0] as value (value)}
        <ToggleGroup.Item value={String(value)} class='grow'>
          {value === 0
            ? $LL.settings.auto()
            : value}
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </SettingsRow>

  <SettingsSlider
    title={$LL.settings.maximumRenderScale()}
    helpText={$LL.settings.maximumRenderScaleHelp()}
    controlId='shader-render-scale'
    disabled={busy}
    value={renderScale}
    min={0.25}
    max={1}
    step={[0.25, 0.5, 0.75, 1]}
    format={value => `${value}x`}
    onchange={renderScale => onchange({ renderScale })}
  />

  {#if shaderMetrics.current}
    {@const metrics = shaderMetrics.current}
    <div
      class='grid grid-cols-2 gap-2 p-4 text-xs'
      aria-label={$LL.settings.animatedBackgroundPerformance()}
    >
      <div class='rounded-sm border border-(--border) p-2'>
        <div class='text-[9px] text-(--muted-foreground)'>{$LL.settings.metricFps()}</div>
        <div
          class='font-mono tabular-nums {metrics.level === 'frozen'
            ? 'text-(--destructive)'
            : levelFps(metrics.fps, metrics.targetFps) === 'danger'
            ? 'text-(--destructive)'
            : levelFps(metrics.fps, metrics.targetFps) === 'warn'
            ? 'text-(--warn)'
            : 'text-(--foreground)'}'
        >
          {metrics.level === 'frozen'
            ? '—'
            : metrics.fps.toFixed(0)}
        </div>
      </div>
      <div class='rounded-sm border border-(--border) p-2'>
        <div class='text-[9px] text-(--muted-foreground)'>{$LL.settings.metricFrame()}</div>
        <div
          class='font-mono tabular-nums {levelFrame(metrics.frameMs, metrics.nominalMs) === 'danger'
            ? 'text-(--destructive)'
            : levelFrame(metrics.frameMs, metrics.nominalMs) === 'warn'
            ? 'text-(--warn)'
            : 'text-(--foreground)'}'
        >
          {metrics.frameMs.toFixed(1)} ms
        </div>
      </div>
      <div class='rounded-sm border border-(--border) p-2'>
        <div class='text-[9px] text-(--muted-foreground)'>{$LL.settings.metricWorst()}</div>
        <div
          class='font-mono tabular-nums {levelWorst(metrics.worstMs, metrics.nominalMs) === 'danger'
            ? 'text-(--destructive)'
            : levelWorst(metrics.worstMs, metrics.nominalMs) === 'warn'
            ? 'text-(--warn)'
            : 'text-(--foreground)'}'
        >
          {metrics.worstMs.toFixed(1)} ms
        </div>
      </div>
      <div class='rounded-sm border border-(--border) p-2'>
        <div class='text-[9px] text-(--muted-foreground)'>{$LL.settings.metricPriority()}</div>
        <div
          class='font-mono tabular-nums {metrics.level === 'frozen'
            ? 'text-(--destructive)'
            : metrics.level === 'reduced'
            ? 'text-(--warn)'
            : 'text-(--foreground)'}'
        >
          {metrics.quality === 'motion'
            ? $LL.settings.frameRate()
            : $LL.settings.resolution()} · {metrics.level}
        </div>
      </div>
    </div>
  {:else}
    <p class='p-4 text-[10px] leading-relaxed text-(--muted-foreground)'>
      {$LL.settings.noAnimatedBackground()}
    </p>
  {/if}

</CollapsibleSection>
