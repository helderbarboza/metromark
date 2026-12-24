<script lang='ts'>
  import type { Settings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import * as Field from '$lib/components/ui/field'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_MODE_VALUES } from '$lib/config'
  import { settingsRowClass } from '$lib/settings-field'

  type BackgroundMode = NonNullable<Settings['backgroundMode']>

  interface Props {
    value: Settings['backgroundMode']
    busy: boolean
    onchange: (value: BackgroundMode) => void
  }

  const { value, busy, onchange }: Props = $props()

  const selected = $derived(value ?? 'fullScreen')
</script>

<Field.Field orientation='responsive' class={settingsRowClass}>
  <Field.Content>
    <Field.Title id='background-mode-title'>
      {$LL.settings.background.placement.label()}
    </Field.Title>
    <Field.Description id='background-mode-help'>
      {$LL.settings.background.placement.help()}
    </Field.Description>
  </Field.Content>
  <ToggleGroup.Root
    type='single'
    id='background-mode'
    aria-labelledby='background-mode-title'
    aria-describedby='background-mode-help'
    value={selected}
    disabled={busy}
    class='w-full sm:w-auto sm:min-w-56'
    onValueChange={(next) => {
      const mode = BACKGROUND_MODE_VALUES.find(item => item === next)
      if (mode)
        onchange(mode)
    }}
  >
    <ToggleGroup.Item value='tile' class='grow'>
      {$LL.settings.background.placement.tiles()}
    </ToggleGroup.Item>
    <ToggleGroup.Item value='fullScreen' class='grow'>
      {$LL.settings.background.placement.fullScreen()}
    </ToggleGroup.Item>
  </ToggleGroup.Root>
</Field.Field>
