<script lang='ts'>
  import LL from '$i18n/i18n-svelte'

  import { Button, buttonVariants } from '$lib/components/ui/button'
  import * as ButtonGroup from '$lib/components/ui/button-group'
  import * as ColorPicker from '$lib/components/ui/color-picker'
  import * as Field from '$lib/components/ui/field'
  import * as Popover from '$lib/components/ui/popover'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { settingsRowClass } from '$lib/settings-field'
  import { cn } from '$lib/utils'

  interface Props {
    auto: boolean
    color?: string
    busy: boolean
    idPrefix: string
    onchange: (auto: boolean, color?: string) => void
  }

  const DEFAULT_CUSTOM_COLOR = '#000000'

  const { auto, color, busy, idPrefix, onchange }: Props = $props()

  function selectMode(mode: string) {
    if (mode === 'auto') {
      onchange(true, color)
      return
    }
    if (mode === 'custom')
      onchange(false, color || DEFAULT_CUSTOM_COLOR)
  }

  const value = $derived(color || DEFAULT_CUSTOM_COLOR)

  function formatForColor(value: string | undefined): ColorPicker.ColorFormat {
    if (value?.startsWith('rgb('))
      return 'rgb'
    if (value?.startsWith('hsl('))
      return 'hsl'
    return 'hex'
  }

  let format = $derived(formatForColor(color))

  const swatch = $derived(
    `linear-gradient(${value}, ${value}), repeating-conic-gradient(#d4d4d4 0% 25%, #fff 0% 50%) 50% / 8px 8px`,
  )
</script>

<Field.Field orientation='responsive' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id={`${idPrefix}-source-title`}>
      {$LL.settings.background.color.label()}
    </Field.Title>
    <Field.Description id={`${idPrefix}-source-help`}>
      {$LL.settings.background.color.help()}
    </Field.Description>
  </Field.Content>
  <ToggleGroup.Root
    type='single'
    id={`${idPrefix}-source`}
    aria-labelledby={`${idPrefix}-source-title`}
    aria-describedby={`${idPrefix}-source-help`}
    value={auto ? 'auto' : 'custom'}
    disabled={busy}
    onValueChange={(mode) => {
      if (!mode)
        return
      selectMode(mode)
    }}
  >
    <ToggleGroup.Item value='auto' class='grow'>
      {$LL.settings.background.color.auto()}
    </ToggleGroup.Item>
    <ToggleGroup.Item value='custom' class='grow'>
      {$LL.settings.background.color.custom()}
    </ToggleGroup.Item>
  </ToggleGroup.Root>
</Field.Field>
{#if !auto}
  <Field.Field orientation='horizontal' class={settingsRowClass}>
    <Field.Content>
      <Field.Label for={`${idPrefix}-color`} id={`${idPrefix}-color-title`}>
        {$LL.settings.background.color.customColor()}
      </Field.Label>
      <Field.Description id={`${idPrefix}-color-help`}>
        {$LL.settings.background.color.customColorHelp()}
      </Field.Description>
    </Field.Content>
    <div class='flex items-center gap-2.5'>
      <p class='m-0 text-xs uppercase tabular-nums'>
        {value}
      </p>
      <ColorPicker.Root
        bind:format
        value={value}
        disabled={busy}
        onValueChange={v => onchange(false, v)}
        class='w-fit'
      >
        <Popover.Root>
          <Popover.Trigger
            id={`${idPrefix}-color`}
            aria-label='Pick a color'
            class={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'p-1')}
          >
            <span class='size-full rounded-sm ring-1 ring-black/10 ring-inset' style:background={swatch}></span>
          </Popover.Trigger>
          <Popover.Content class='w-80 gap-3 p-3'>
            <ColorPicker.Area />
            <ColorPicker.HueSlider />
            <div class='flex gap-2'>
              <!-- hsb isn't a CSS color, so leave it out when `value` paints the trigger -->
              <ColorPicker.FormatSelect formats={['hex', 'rgb', 'hsl']} />
              <ButtonGroup.Root class='grid flex-1 grid-cols-4'>
                <ColorPicker.ChannelInputs />
              </ButtonGroup.Root>
            </div>
          </Popover.Content>
        </Popover.Root>
      </ColorPicker.Root>
    </div>
  </Field.Field>
{/if}
