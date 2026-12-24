<script lang='ts'>
  import LL from '$i18n/i18n-svelte'
  import ColorInput from '$lib/components/atoms/ColorInput.svelte'
  import * as Field from '$lib/components/ui/field'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { settingsRowClass } from '$lib/settings-field'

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
      <p class='m-0 text-xs uppercase'>
        {color || DEFAULT_CUSTOM_COLOR}
      </p>
      <ColorInput
        id={`${idPrefix}-color`}
        disabled={busy}
        value={color || DEFAULT_CUSTOM_COLOR}
        ariaDescribedBy={`${idPrefix}-color-help`}
        onValueChange={value => onchange(false, value)}
      />
    </div>
  </Field.Field>
{/if}
