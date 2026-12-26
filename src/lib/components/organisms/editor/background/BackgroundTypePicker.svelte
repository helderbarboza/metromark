<script lang='ts'>
  import type { BackgroundType } from '$lib/background-selection'
  import type { IconName } from '$lib/icons'
  import LL from '$i18n/i18n-svelte'
  import { BACKGROUND_TYPES, isBackgroundType } from '$lib/background-selection'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import * as Field from '$lib/components/ui/field'
  import * as Select from '$lib/components/ui/select'
  import { settingsRowClass } from '$lib/settings-field'

  interface Props {
    value: BackgroundType
    busy: boolean
    onchange: (type: BackgroundType) => void
  }

  const { value, busy, onchange }: Props = $props()

  const icons: Record<BackgroundType, IconName> = {
    color: 'color',
    image: 'image',
    shader: 'paintBrush',
    youtube: 'globe',
  }
</script>

<Field.Field orientation='responsive' class={settingsRowClass}>
  <Field.Content>
    <Field.Label for='background-type' id='background-type-title'>
      {$LL.settings.background.type.label()}
    </Field.Label>
    <Field.Description id='background-type-help'>
      {$LL.settings.background.type.help()}
    </Field.Description>
  </Field.Content>
  <Select.Root
    type='single'
    value={value}
    disabled={busy}
    onValueChange={(next) => {
      if (isBackgroundType(next))
        onchange(next)
    }}
  >
    <Select.Trigger
      id='background-type'
      class='max-w-42 min-w-40'
      aria-labelledby='background-type-title'
      aria-describedby='background-type-help'
    >
      <div class='flex min-w-0 items-center gap-2'>
        <Icon name={icons[value]} class='size-3.5' />
        <span class='truncate'>{$LL.settings.background.type[value]()}</span>
      </div>
    </Select.Trigger>
    <Select.Content>
      <Select.Group>
        {#each BACKGROUND_TYPES as type (type)}
          <Select.Item value={type} label={$LL.settings.background.type[type]()}>
            <Icon name={icons[type]} class='size-3.5' />
            {$LL.settings.background.type[type]()}
          </Select.Item>
        {/each}
      </Select.Group>
    </Select.Content>
  </Select.Root>
</Field.Field>
