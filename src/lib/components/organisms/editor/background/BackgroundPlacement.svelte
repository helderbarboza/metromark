<script lang='ts'>
  import type { Settings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import SettingsCard from '$lib/components/molecules/SettingsCard.svelte'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_MODE_VALUES } from '$lib/config'

  type BackgroundMode = NonNullable<Settings['backgroundMode']>

  interface Props {
    value: Settings['backgroundMode']
    busy: boolean
    onchange: (value: BackgroundMode) => void
  }

  const { value, busy, onchange }: Props = $props()

  const selected = $derived(value ?? 'fullScreen')
</script>

<SettingsCard
  title={$LL.settings.backgroundModeTitle()}
  helpText={$LL.settings.backgroundModeHelp()}
  icon='customize'
  controlId='background-mode'
  wideControl
>
  <ToggleGroup.Root
    type='single'
    id='background-mode'
    aria-labelledby='background-mode-title'
    aria-describedby='background-mode-help'
    value={selected}
    disabled={busy}
    onValueChange={(next) => {
      const mode = BACKGROUND_MODE_VALUES.find(item => item === next)
      if (mode)
        onchange(mode)
    }}
  >
    <ToggleGroup.Item value='tile' class='grow'>{$LL.settings.tileBackground()}</ToggleGroup.Item>
    <ToggleGroup.Item value='fullScreen' class='grow'>
      {$LL.settings.fullScreenBackground()}
    </ToggleGroup.Item>
  </ToggleGroup.Root>
</SettingsCard>
