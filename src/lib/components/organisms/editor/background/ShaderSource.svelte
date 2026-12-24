<script lang='ts'>
  import type { ShaderBackgroundSettings } from '$lib/config'
  import type { ShaderBenchmarkResult } from '$lib/shaders/benchmark.svelte'
  import LL from '$i18n/i18n-svelte'
  import ShaderThumb from '$lib/components/molecules/ShaderThumb.svelte'
  import * as Field from '$lib/components/ui/field'
  import { Switch } from '$lib/components/ui/switch'
  import { BACKGROUND_DEFAULTS } from '$lib/config'
  import { settingsRowClass } from '$lib/settings-field'
  import { NONE_SHADER_ID, shaderList } from '$lib/shaders'

  interface Props {
    background: ShaderBackgroundSettings
    busy: boolean
    reducedMotion: boolean
    benchmarkRunning: boolean
    resultFor: (id: string) => ShaderBenchmarkResult | null
    onchange: (patch: Partial<ShaderBackgroundSettings>) => void
  }

  const {
    background,
    busy,
    reducedMotion,
    benchmarkRunning,
    resultFor,
    onchange,
  }: Props = $props()

  const SHADERS = shaderList
  const nonePressed = $derived(background.shaderId === NONE_SHADER_ID)
</script>

<div class='py-3'>
  <div class='grid grid-cols-2 gap-2'>
    <ShaderThumb
      shader={null}
      pressed={nonePressed}
      disabled={busy || benchmarkRunning}
      {reducedMotion}
      onselect={() => onchange({ shaderId: NONE_SHADER_ID })}
    />
    {#each SHADERS as shader (shader.id)}
      <ShaderThumb
        {shader}
        pressed={background.shaderId === shader.id}
        disabled={busy || benchmarkRunning}
        {reducedMotion}
        benchmark={resultFor(shader.id)}
        onselect={() => onchange({ shaderId: shader.id })}
      />
    {/each}
  </div>
</div>

<Field.Field orientation='horizontal' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id='shader-mouse-title'>
      {$LL.settings.background.shader.mouse.label()}
    </Field.Title>
    <Field.Description id='shader-mouse-help'>
      {$LL.settings.background.shader.mouse.help()}
    </Field.Description>
  </Field.Content>
  <Switch
    id='shader-mouse'
    aria-labelledby='shader-mouse-title'
    aria-describedby='shader-mouse-help'
    checked={background.mouseInteraction ?? BACKGROUND_DEFAULTS.shader.mouseInteraction}
    disabled={busy}
    onCheckedChange={mouseInteraction => onchange({ mouseInteraction })}
  />
</Field.Field>
