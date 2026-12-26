<script lang='ts'>
  import type { AnimatedBackground, BackgroundPatch } from '$lib/background-selection'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Field from '$lib/components/ui/field'
  import { Slider } from '$lib/components/ui/slider'
  import { Switch } from '$lib/components/ui/switch'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS, PLAYBACK_RATE_VALUES } from '$lib/config'
  import { settingsRowClass } from '$lib/settings-field'
  import { createSliderCommit } from '$lib/slider-commit.svelte'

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

  const speed = createSliderCommit({
    value: () => background.type === 'shader'
      ? (background.speed ?? BACKGROUND_DEFAULTS.shader.speed)
      : BACKGROUND_DEFAULTS.shader.speed,
    onchange: value => onchange({ speed: value }),
  })
</script>

<Field.Field orientation='horizontal' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id={`${background.type}-paused-title`}>
      {$LL.settings.background.shader.pause.label()}
    </Field.Title>
    <Field.Description id={`${background.type}-paused-help`}>
      {$LL.settings.background.shader.pause.help()}
    </Field.Description>
  </Field.Content>
  <Switch
    id={`${background.type}-paused`}
    aria-labelledby={`${background.type}-paused-title`}
    aria-describedby={`${background.type}-paused-help`}
    checked={paused}
    disabled={busy}
    onCheckedChange={value => onchange({ paused: value })}
  />
</Field.Field>

{#if background.type === 'shader'}
  <Field.Field orientation='horizontal' class={settingsRowClass}>
    <Field.Content>
      <Field.Title id='shader-speed-title'>
        {$LL.settings.background.shader.speed.label()}
      </Field.Title>
      <Field.Description id='shader-speed-help'>
        {$LL.settings.background.shader.speed.help()}
      </Field.Description>
    </Field.Content>
    <div class='flex items-center gap-3'>
      <span class='w-10 text-right text-sm tabular-nums'>{speed.draft.toFixed(1)}x</span>
      <div class='flex w-32 flex-col gap-1'>
        <Slider
          id='shader-speed'
          aria-labelledby='shader-speed-title'
          aria-describedby='shader-speed-help'
          class='w-full'
          type='single'
          value={speed.draft}
          min={0.1}
          max={4}
          step={0.1}
          disabled={busy}
          onValueChange={speed.change}
          onValueCommit={speed.finish}
        />
        <div class='flex justify-between text-xs text-(--muted-foreground)' aria-hidden='true'>
          <span>0.1x</span>
          <span>4x</span>
        </div>
      </div>
      <Button
        variant='ghost'
        size='icon-xs'
        aria-label={$LL.settings.background.playback.resetSpeed()}
        disabled={busy}
        onclick={() => onchange({ speed: BACKGROUND_DEFAULTS.shader.speed })}
      >
        <Icon name='arrowReset' class="size-3.5" />
      </Button>
    </div>
  </Field.Field>
{:else}
  <Field.Field orientation='responsive' class={settingsRowClass}>
    <Field.Content>
      <Field.Title id='youtube-speed-title'>
        {$LL.settings.background.playback.speed.label()}
      </Field.Title>
      <Field.Description id='youtube-speed-help'>
        {$LL.settings.background.playback.speed.help()}
      </Field.Description>
    </Field.Content>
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
  </Field.Field>
{/if}
