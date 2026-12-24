<script
  module
  lang='ts'
>
  import * as Field from '$lib/components/ui/field'
  import * as RadioGroup from '$lib/components/ui/radio-group'
  import { Switch } from '$lib/components/ui/switch'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { settingsGroupSetClass, settingsRowClass, settingsSetClass } from '$lib/settings-field'
  import { defineMeta } from '@storybook/addon-svelte-csf'

  const { Story } = defineMeta({
    title: 'Organisms/Settings fields',
    tags: ['autodocs'],
    parameters: { layout: 'padded' },
  })
</script>

<Story name='General tab'>
  <div class='w-180 max-w-full'>
    <Field.Group>
      <Field.Set class={settingsSetClass}>
        <Field.Field orientation='responsive' class={settingsRowClass}>
          <Field.Content>
            <Field.Label for='story-language' id='story-language-title'>Language</Field.Label>
            <Field.Description id='story-language-help'>
              Choose the language MetroMark uses for its interface
            </Field.Description>
          </Field.Content>
          <select
            id='story-language'
            aria-describedby='story-language-help'
            class='
              h-9 min-w-40 rounded-sm border border-(--border) bg-(--secondary) px-3
              text-sm text-(--foreground)
            '
          >
            <option value='auto' selected>System (English)</option>
            <option value='en'>English</option>
            <option value='de'>Deutsch</option>
          </select>
        </Field.Field>
      </Field.Set>
    </Field.Group>
  </div>
</Story>

<Story name='Appearance tab'>
  <div class='w-180 max-w-full'>
    <Field.Group>
      <Field.Set class={settingsSetClass}>
        <Field.Field orientation='responsive' class={settingsRowClass}>
          <Field.Content>
            <Field.Title id='story-mode-title'>Mode</Field.Title>
            <Field.Description id='story-mode-help'>
              Light, dark, or match the system
            </Field.Description>
          </Field.Content>
          <ToggleGroup.Root
            type='single'
            value='system'
            aria-labelledby='story-mode-title'
            aria-describedby='story-mode-help'
            class='w-full sm:w-auto sm:min-w-56'
          >
            <ToggleGroup.Item value='system' class='grow'>System (Dark)</ToggleGroup.Item>
            <ToggleGroup.Item value='light' class='grow'>Light</ToggleGroup.Item>
            <ToggleGroup.Item value='dark' class='grow'>Dark</ToggleGroup.Item>
          </ToggleGroup.Root>
        </Field.Field>
      </Field.Set>

      <Field.Set class={settingsSetClass}>
        <Field.Legend>Themes</Field.Legend>
        <Field.Description>Pick the colors used in light and dark mode</Field.Description>
        <div class='grid grid-cols-3 gap-2'>
          {#each ['Metro', 'Nord', 'Solar'] as theme (theme)}
            <button
              type='button'
              class='
                rounded-sm border border-(--border) bg-(--secondary) px-3 py-6 text-xs
                text-(--foreground)
              '
            >
              {theme}
            </button>
          {/each}
        </div>
      </Field.Set>
    </Field.Group>
  </div>
</Story>

<Story name='Tiles tab'>
  <div class='w-180 max-w-full'>
    <Field.Group>
      <Field.Set class={settingsGroupSetClass}>
        <Field.Legend variant='label' id='story-grid-title'>Grid view</Field.Legend>
        <Field.Description id='story-grid-help'>
          Classic spreads tiles across the board; Dock packs them along the bottom edge
        </Field.Description>
        <RadioGroup.Root
          value='classic'
          aria-labelledby='story-grid-title'
          aria-describedby='story-grid-help'
        >
          {#each [
            { value: 'classic', title: 'Classic', help: 'Spreads tiles across the whole board' },
            { value: 'dock', title: 'Dock', help: 'Packs tiles along the bottom edge' },
          ] as option (option.value)}
            <Field.Label for={`story-grid-${option.value}`}>
              <Field.Field orientation='horizontal' class={settingsRowClass}>
                <Field.Content>
                  <Field.Title>{option.title}</Field.Title>
                  <Field.Description>
                    {option.help}
                  </Field.Description>
                </Field.Content>
                <RadioGroup.Item
                  value={option.value}
                  id={`story-grid-${option.value}`}
                  aria-label={option.title}
                />
              </Field.Field>
            </Field.Label>
          {/each}
        </RadioGroup.Root>
      </Field.Set>

      <Field.Set class={settingsSetClass}>
        <Field.Field orientation='horizontal' class={settingsRowClass}>
          <Field.Content>
            <Field.Label for='story-domains' id='story-domains-title'>
              Show website addresses
            </Field.Label>
            <Field.Description id='story-domains-help'>
              Show the domain under each tile title
            </Field.Description>
          </Field.Content>
          <Switch
            id='story-domains'
            aria-labelledby='story-domains-title'
            aria-describedby='story-domains-help'
            checked
          />
        </Field.Field>
      </Field.Set>
    </Field.Group>
  </div>
</Story>

<Story name='Background tab'>
  <div class='w-180 max-w-full'>
    <Field.Group>
      <Field.Set class={settingsSetClass}>
        <Field.Field orientation='responsive' class={settingsRowClass}>
          <Field.Content>
            <Field.Title id='story-placement-title'>Background placement</Field.Title>
            <Field.Description id='story-placement-help'>
              Where the background appears
            </Field.Description>
          </Field.Content>
          <ToggleGroup.Root
            type='single'
            value='fullScreen'
            aria-labelledby='story-placement-title'
            aria-describedby='story-placement-help'
            class='w-full sm:w-auto sm:min-w-56'
          >
            <ToggleGroup.Item value='tile' class='grow'>In tiles</ToggleGroup.Item>
            <ToggleGroup.Item value='fullScreen' class='grow'>Full screen</ToggleGroup.Item>
          </ToggleGroup.Root>
        </Field.Field>
      </Field.Set>

      <Field.Set class={settingsSetClass}>
        <Field.Legend>Source</Field.Legend>
        <Field.Description>Content for the selected background type.</Field.Description>
        <Field.Field orientation='responsive' class={settingsRowClass}>
          <Field.Content>
            <Field.Title id='story-color-title'>Background color</Field.Title>
            <Field.Description id='story-color-help'>
              Shows behind the background when it does not cover the screen
            </Field.Description>
          </Field.Content>
          <ToggleGroup.Root
            type='single'
            value='auto'
            aria-labelledby='story-color-title'
            aria-describedby='story-color-help'
          >
            <ToggleGroup.Item value='auto' class='grow'>Auto</ToggleGroup.Item>
            <ToggleGroup.Item value='custom' class='grow'>Custom</ToggleGroup.Item>
          </ToggleGroup.Root>
        </Field.Field>
      </Field.Set>
    </Field.Group>
  </div>
</Story>

<Story name='Advanced tab'>
  <div class='w-180 max-w-full'>
    <Field.Group>
      <Field.Set class={settingsGroupSetClass}>
        <Field.Legend variant='label' id='story-quality-title'>Shader options</Field.Legend>
        <Field.Description id='story-quality-help'>
          Prioritize frame rate or render resolution
        </Field.Description>
        <RadioGroup.Root
          value='motion'
          aria-labelledby='story-quality-title'
          aria-describedby='story-quality-help'
        >
          {#each [
            { value: 'motion', title: 'Frame rate', help: 'Smoother animation, lower resolution' },
            { value: 'detail', title: 'Resolution', help: 'Sharper image, lower frame rate' },
          ] as option (option.value)}
            <Field.Label for={`story-quality-${option.value}`}>
              <Field.Field orientation='horizontal' class={settingsRowClass}>
                <Field.Content>
                  <Field.Title>{option.title}</Field.Title>
                  <Field.Description>
                    {option.help}
                  </Field.Description>
                </Field.Content>
                <RadioGroup.Item
                  value={option.value}
                  id={`story-quality-${option.value}`}
                  aria-label={option.title}
                />
              </Field.Field>
            </Field.Label>
          {/each}
        </RadioGroup.Root>
      </Field.Set>

      <Field.Set class={settingsSetClass}>
        <Field.Field orientation='responsive' class={settingsRowClass}>
          <Field.Content>
            <Field.Title id='story-factory-title'>Factory reset</Field.Title>
            <Field.Description id='story-factory-help'>
              Reset colors, sizes, placements and display options
            </Field.Description>
          </Field.Content>
          <button
            type='button'
            class='
              h-9 rounded-sm border border-(--border) bg-(--secondary) px-3 text-sm
              text-(--foreground)
            '
          >
            Factory reset
          </button>
        </Field.Field>
      </Field.Set>
    </Field.Group>
  </div>
</Story>
