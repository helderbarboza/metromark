<script lang='ts'>
  import type { Settings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import SettingsCard from '$lib/components/molecules/SettingsCard.svelte'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'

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
>
  <ToggleGroup.Root
    type='single'
    id='background-mode'
    aria-labelledby='background-mode-title'
    aria-describedby='background-mode-help'
    value={selected}
    disabled={busy}
    onValueChange={(next) => {
      if (next === 'tile' || next === 'fullScreen')
        onchange(next)
    }}
  >
    <ToggleGroup.Item value='tile' class='grow'>{$LL.settings.tileBackground()}</ToggleGroup.Item>
    <ToggleGroup.Item value='fullScreen' class='grow'>
      {$LL.settings.fullScreenBackground()}
    </ToggleGroup.Item>
  </ToggleGroup.Root>
</SettingsCard>
