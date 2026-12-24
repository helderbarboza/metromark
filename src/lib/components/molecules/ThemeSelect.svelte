<script lang='ts'>
  import LL from '$i18n/i18n-svelte'
  import * as Field from '$lib/components/ui/field'
  import * as Select from '$lib/components/ui/select'
  import { settingsRowClass } from '$lib/settings-field'
  import {
    DARK_THEMES,
    getThemeSelections,
    isOneOf,
    LIGHT_THEMES,
    setThemeForMode,
  } from '$lib/theme-picker'
  import { getTheme } from '$lib/themes.js'

  interface Props {
    mode: 'light' | 'dark'
  }

  const { mode }: Props = $props()

  const id = $derived(`${mode}-theme`)
  const labelId = $derived(`${mode}-theme-title`)
  const themeNames = $derived(
    mode === 'light'
      ? LIGHT_THEMES
      : DARK_THEMES,
  )
  const label = $derived(
    mode === 'light'
      ? $LL.settings.appearance.themes.light()
      : $LL.settings.appearance.themes.dark(),
  )

  let current = $state(getThemeSelections())
  const selected = $derived(current[mode])
  const selectedLabel = $derived(getTheme(selected)?.label ?? selected)

  function choose(next: string) {
    if (mode === 'light' && isOneOf(next, LIGHT_THEMES))
      setThemeForMode('light', next)
    else if (mode === 'dark' && isOneOf(next, DARK_THEMES))
      setThemeForMode('dark', next)
    current = getThemeSelections()
  }
</script>

{#snippet swatch(themeName: string)}
  {@const theme = getTheme(themeName)}
  {#if theme}
    <svg
      xmlns='http://www.w3.org/2000/svg'
      width='24'
      height='24'
      aria-hidden='true'
      class='size-6 shrink-0'
    >
      <rect
        width='24'
        height='24'
        fill={theme.base00}
        rx='4'
        ry='4'
      />
      <rect
        width='8'
        height='8'
        x='3'
        y='3'
        fill={theme.base08}
        rx='2'
        ry='2'
      />
      <rect
        width='8'
        height='8'
        x='13'
        y='3'
        fill={theme.base09}
        rx='2'
        ry='2'
      />
      <rect
        width='8'
        height='8'
        x='3'
        y='13'
        fill={theme.base0B}
        rx='2'
        ry='2'
      />
      <rect
        width='8'
        height='8'
        x='13'
        y='13'
        fill={theme.base0D}
        rx='2'
        ry='2'
      />
    </svg>
  {/if}
{/snippet}

<Field.Field orientation='responsive' class={settingsRowClass}>
  <Field.Content>
    <Field.Label for={id} id={labelId}>{label}</Field.Label>
  </Field.Content>
  <Select.Root
    type='single'
    value={selected}
    onValueChange={choose}
  >
    <Select.Trigger
      {id}
      class='max-w-full min-w-44'
      aria-labelledby={labelId}
    >
      <div class='flex min-w-0 items-center gap-2'>
        {@render swatch(selected)}
        <span class='truncate'>{selectedLabel}</span>
      </div>
    </Select.Trigger>
    <Select.Content>
      <Select.Group>
        {#each themeNames as themeName (themeName)}
          <Select.Item value={themeName} label={getTheme(themeName)?.label ?? themeName}>
            {@render swatch(themeName)}
            <span class='truncate'>{getTheme(themeName)?.label ?? themeName}</span>
          </Select.Item>
        {/each}
      </Select.Group>
    </Select.Content>
  </Select.Root>
</Field.Field>
