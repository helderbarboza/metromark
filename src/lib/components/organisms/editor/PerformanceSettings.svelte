<script lang='ts'>
  import type { BackgroundPatch } from '$lib/background-selection'
  import type { Settings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import * as Field from '$lib/components/ui/field'
  import * as RadioGroup from '$lib/components/ui/radio-group'
  import { Slider } from '$lib/components/ui/slider'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS, SHADER_QUALITY_VALUES } from '$lib/config'
  import { settingsGroupSetClass, settingsRowClass, settingsSetClass } from '$lib/settings-field'
  import { shaderMetrics } from '$lib/shaders/metrics.svelte'
  import { levelFps, levelFrame, levelWorst } from '$lib/shaders/quality'
  import { createSliderCommit } from '$lib/slider-commit.svelte'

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

  const renderScale = createSliderCommit({
    value: () => shader?.renderScale ?? BACKGROUND_DEFAULTS.shader.renderScale,
    onchange: value => onchange({ renderScale: value }),
  })
</script>

{#if background.type !== 'shader'}
  <p class='text-sm text-(--muted-foreground)'>
    {$LL.settings.advanced.performance.appliesToShader()}
  </p>
{/if}

<Field.Set class={settingsSetClass}>
  <Field.Legend>{$LL.settings.advanced.shaderOptions()}</Field.Legend>

  <Field.Set class={`px-0! ${settingsGroupSetClass}`}>
    <Field.Legend variant='label' id='shader-quality-title'>
      {$LL.settings.advanced.performance.priority.label()}
    </Field.Legend>
    <Field.Description id='shader-quality-help'>
      {$LL.settings.advanced.performance.priority.help()}
    </Field.Description>
    <RadioGroup.Root
      value={quality}
      disabled={busy}
      aria-labelledby='shader-quality-title'
      aria-describedby='shader-quality-help'
      onValueChange={(next) => {
        const quality = SHADER_QUALITY_VALUES.find(item => item === next)
        if (quality)
          onchange({ quality })
      }}
    >
      {#each SHADER_QUALITY_VALUES as option (option)}
        <Field.Label for={`shader-quality-${option}`}>
          <Field.Field orientation='horizontal' class={settingsRowClass}>
            <Field.Content>
              <Field.Title>
                {option === 'motion'
                  ? $LL.settings.advanced.performance.priority.frameRate()
                  : $LL.settings.advanced.performance.priority.resolution()}
              </Field.Title>
              <Field.Description>
                {option === 'motion'
                  ? $LL.settings.advanced.performance.priority.frameRateHelp()
                  : $LL.settings.advanced.performance.priority.resolutionHelp()}
              </Field.Description>
            </Field.Content>
            <RadioGroup.Item
              value={option}
              id={`shader-quality-${option}`}
              aria-label={option === 'motion'
                ? $LL.settings.advanced.performance.priority.frameRate()
                : $LL.settings.advanced.performance.priority.resolution()}
            />
          </Field.Field>
        </Field.Label>
      {/each}
    </RadioGroup.Root>
  </Field.Set>

  <Field.Field orientation='responsive' class={settingsRowClass}>
    <Field.Content>
      <Field.Title id='shader-fps-title'>
        {$LL.settings.advanced.performance.maximumFps.label()}
      </Field.Title>
      <Field.Description id='shader-fps-help'>
        {$LL.settings.advanced.performance.maximumFps.help()}
      </Field.Description>
    </Field.Content>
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
            ? $LL.settings.advanced.performance.maximumFps.auto()
            : value}
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </Field.Field>

  <Field.Field orientation='horizontal' class={settingsRowClass}>
    <Field.Content>
      <Field.Title id='shader-render-scale-title'>
        {$LL.settings.advanced.performance.renderScale.label()}
      </Field.Title>
      <Field.Description id='shader-render-scale-help'>
        {$LL.settings.advanced.performance.renderScale.help()}
      </Field.Description>
    </Field.Content>
    <div class='flex items-center gap-3'>
      <span class='w-10 text-right text-sm tabular-nums'>{renderScale.draft}x</span>
      <div class='flex w-32 flex-col gap-1'>
        <Slider
          id='shader-render-scale'
          aria-labelledby='shader-render-scale-title'
          aria-describedby='shader-render-scale-help'
          class='w-full'
          type='single'
          value={renderScale.draft}
          min={0.25}
          max={1}
          step={[0.25, 0.5, 0.75, 1]}
          disabled={busy}
          onValueChange={renderScale.change}
          onValueCommit={renderScale.finish}
        />
        <div class='flex justify-between text-xs text-(--muted-foreground)' aria-hidden='true'>
          <span>0.25x</span>
          <span>1x</span>
        </div>
      </div>
    </div>
  </Field.Field>

  {#if shaderMetrics.current}
    {@const metrics = shaderMetrics.current}
    <div
      class='grid grid-cols-2 gap-2 text-xs'
      aria-label={$LL.settings.advanced.performance.metrics.title()}
    >
      <div class='rounded-sm border border-(--border) p-2'>
        <div class='text-xs text-(--muted-foreground)'>
          {$LL.settings.advanced.performance.metrics.fps()}
        </div>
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
        <div class='text-xs text-(--muted-foreground)'>
          {$LL.settings.advanced.performance.metrics.frame()}
        </div>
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
        <div class='text-xs text-(--muted-foreground)'>
          {$LL.settings.advanced.performance.metrics.worst()}
        </div>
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
        <div class='text-xs text-(--muted-foreground)'>
          {$LL.settings.advanced.performance.metrics.priority()}
        </div>
        <div
          class='font-mono tabular-nums {metrics.level === 'frozen'
            ? 'text-(--destructive)'
            : metrics.level === 'reduced'
            ? 'text-(--warn)'
            : 'text-(--foreground)'}'
        >
          {metrics.quality === 'motion'
            ? $LL.settings.advanced.performance.priority.frameRate()
            : $LL.settings.advanced.performance.priority.resolution()} · {metrics.level}
        </div>
      </div>
    </div>
  {:else}
    <p class='text-sm/relaxed text-(--muted-foreground)'>
      {$LL.settings.advanced.performance.metrics.none()}
    </p>
  {/if}
</Field.Set>
