<script module lang='ts'>
  let lastTab = 'general'
</script>

<script lang='ts'>
  import type { IconName } from '$lib/icons'
  import type { GridView } from '$lib/layout'
  import type { LanguageSetting } from '$lib/locale'
  import type { Command, Settings } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import { patchBackground } from '$lib/background-selection'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import DialogError from '$lib/components/molecules/DialogError.svelte'
  import ThemeSelect from '$lib/components/molecules/ThemeSelect.svelte'
  import { createDialogCommand } from '$lib/components/organisms/editor/dialog-command.svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Field from '$lib/components/ui/field'
  import * as RadioGroup from '$lib/components/ui/radio-group'
  import * as Select from '$lib/components/ui/select'
  import { Switch } from '$lib/components/ui/switch'
  import * as Tabs from '$lib/components/ui/tabs'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import * as Tooltip from '$lib/components/ui/tooltip'
  import { DENSITY_VALUES } from '$lib/config'
  import { observeWidth } from '$lib/element-width'
  import { GRID_VIEW_IDS, isGridView } from '$lib/layout'
  import { APP_LOCALES, isLanguageSetting, LANGUAGE_NATIVE_NAMES, resolveLocale } from '$lib/locale'
  import { setSettingsContext } from '$lib/settings-context'
  import { settingsGroupSetClass, settingsRowClass, settingsSetClass } from '$lib/settings-field'
  import { cn } from '$lib/utils.js'
  import { setMode, systemPrefersMode, userPrefersMode } from 'mode-watcher'
  import { tick } from 'svelte'
  import BackgroundSettings from './BackgroundSettings.svelte'
  import PerformanceSettings from './PerformanceSettings.svelte'

  interface Props {
    settings: Settings
    oncommand: (command: Command) => Promise<boolean>
    onclose: () => void
    onresetpreview?: () => Promise<void>
  }

  const {
    settings,
    oncommand,
    onclose,
    onresetpreview,
  }: Props = $props()

  const { state: command, send, save, run } = createDialogCommand(() => oncommand, () => onclose)

  const densities = DENSITY_VALUES
  const gridViews = GRID_VIEW_IDS
  const gridViewLabels: Record<GridView, () => string> = {
    classic: () => $LL.settings.tiles.gridView.classic(),
    dock: () => $LL.settings.tiles.gridView.dock(),
  }
  const gridViewHelp: Record<GridView, () => string> = {
    classic: () => $LL.settings.tiles.gridView.classicHelp(),
    dock: () => $LL.settings.tiles.gridView.dockHelp(),
  }
  const densityLabels: Record<typeof DENSITY_VALUES[number], () => string> = {
    comfortable: () => $LL.settings.tiles.density.comfortable(),
    compact: () => $LL.settings.tiles.density.compact(),
  }
  const densityHelp: Record<typeof DENSITY_VALUES[number], () => string> = {
    comfortable: () => $LL.settings.tiles.density.comfortableHelp(),
    compact: () => $LL.settings.tiles.density.compactHelp(),
  }
  const modes = ['system', 'light', 'dark'] as const

  let confirmReset = $state(false)
  let confirmFactory = $state(false)
  let confirmPreview = $state(false)

  async function setting(patch: Partial<Settings>) {
    await save({ type: 'settings.update', patch })
  }

  let activeTab = $state(lastTab)

  const COMPACT_TABS_MAX_WIDTH = 672 - 152
  let dialogWidth = $state(0)
  const compactTabs = $derived(dialogWidth > 0 && dialogWidth < COMPACT_TABS_MAX_WIDTH)

  $effect(() => {
    lastTab = activeTab
  })

  async function focusTab(tab: string) {
    activeTab = tab
    await tick()
    document.getElementById(`settings-tab-${tab}`)?.focus()
  }

  async function cancelConfirmation() {
    const returnId = confirmReset
      ? 'reset-layouts'
      : confirmFactory
      ? 'factory-reset'
      : confirmPreview
      ? 'restore-sample'
      : null
    confirmReset = false
    confirmFactory = false
    confirmPreview = false
    await tick()
    if (returnId)
      document.getElementById(returnId)?.focus()
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape')
      return
    if (!confirmReset && !confirmFactory && !confirmPreview)
      return
    event.preventDefault()
    void cancelConfirmation()
  }

  $effect(() => {
    void activeTab
    confirmReset = false
    confirmFactory = false
    confirmPreview = false
  })

  $effect(() => {
    const confirmId = confirmReset
      ? 'reset-layouts-cancel'
      : confirmFactory
      ? 'factory-reset-cancel'
      : confirmPreview
      ? 'confirm-demo-reset'
      : null
    if (confirmId)
      document.getElementById(confirmId)?.focus()
  })

  setSettingsContext(() => ({
    settings,
    busy: command.busy,
    update: patch => void setting(patch),
    focusTab,
  }))

  async function resetPreview() {
    await run(async () => {
      await onresetpreview?.()
      onclose()
    })
  }

  const isPreview = $derived(typeof onresetpreview === 'function')
  const tabs: { value: string, icon: IconName, label: string }[] = $derived([
    {
      value: 'general',
      icon: 'settings',
      label: $LL.settings.tabs.general(),
    },
    {
      value: 'appearance',
      icon: 'paintBrush',
      label: $LL.settings.tabs.appearance(),
    },
    {
      value: 'tiles',
      icon: 'layoutCellFour',
      label: $LL.settings.tabs.tiles(),
    },
    {
      value: 'background',
      icon: 'image',
      label: $LL.settings.tabs.background(),
    },
    {
      value: 'advanced',
      icon: 'buildingFactory',
      label: $LL.settings.tabs.advanced(),
    },
  ])

  const systemsCaption = $derived(
    systemPrefersMode.current === 'dark'
      ? $LL.settings.appearance.mode.dark()
      : $LL.settings.appearance.mode.light(),
  )
  const detectedLanguage = $derived(
    LANGUAGE_NATIVE_NAMES[resolveLocale('auto')],
  )
  const languageLabel = $derived(
    settings.language === 'auto'
      ? $LL.settings.general.language.system({ language: detectedLanguage })
      : LANGUAGE_NATIVE_NAMES[settings.language],
  )
  const layoutsHelp = $derived(
    confirmReset
      ? $LL.settings.tiles.resetLayouts.confirmHelp()
      : $LL.settings.tiles.resetLayouts.help(),
  )
  const factoryHelp = $derived(
    confirmFactory
      ? $LL.settings.advanced.factoryReset.confirmHelp()
      : $LL.settings.advanced.factoryReset.help(),
  )
</script>

<svelte:window onkeydowncapture={handleKeydown} />

<Tabs.Root
  bind:value={activeTab}
  orientation='vertical'
  class='relative min-h-0 flex-1 gap-0 divide-x'
  {@attach observeWidth(width => (dialogWidth = width))}
>

  <Tabs.List
    variant='line'
    class={cn(
      'h-full! shrink-0 scrollbar-thin justify-start overflow-y-auto p-2',
      { 'w-38': !compactTabs },
    )}
  >
    {#each tabs as { value, label, icon } (value)}
      <Tooltip.Root disabled={!compactTabs}>
        <Tooltip.Trigger>
          {#snippet child({ props })}
            <Tabs.Trigger
              {...props}
              {value}
              id={`settings-tab-${value}`}
              class='grow-0 text-[13px] after:-left-1'
            >
              <Icon name={icon} />
              <span class={compactTabs ? 'sr-only' : undefined}>{label}</span>
            </Tabs.Trigger>
          {/snippet}
        </Tooltip.Trigger>
        <Tooltip.Content side='right' sideOffset={8} arrowClasses='hidden'>{label}</Tooltip.Content>
      </Tooltip.Root>
    {/each}
  </Tabs.List>

  <div
    class='
      min-h-0 min-w-0 flex-1 scrollbar-thin scrollbar-gutter-stable overflow-y-auto px-4
      pt-2 pb-4
      *:grid *:animate-rise-enter *:gap-1
      max-sm:px-2
    '
  >
    <Tabs.Content value='general'>
      <Field.Group>
        <Field.Set class={settingsSetClass}>
          <Field.Field orientation='responsive' class={settingsRowClass}>
            <Field.Content>
              <Field.Label for='language' id='language-title'>
                {$LL.settings.general.language.label()}
              </Field.Label>
              <Field.Description id='language-help'>
                {$LL.settings.general.language.help()}
              </Field.Description>
            </Field.Content>
            <Select.Root
              type='single'
              value={settings.language}
              disabled={command.busy}
              onValueChange={(v) => {
                if (isLanguageSetting(v)) {
                  const language: LanguageSetting = v
                  setting({ language })
                }
              }}
            >
              <Select.Trigger
                id='language'
                class='max-w-full min-w-40'
                aria-labelledby='language-title'
                aria-describedby='language-help'
              >
                <div class='truncate'>{languageLabel}</div>
              </Select.Trigger>
              <Select.Content>
                <Select.Group>
                  <Select.Item value='auto'>
                    {$LL.settings.general.language.system({ language: detectedLanguage })}
                  </Select.Item>
                  {#each APP_LOCALES as lang (lang)}
                    <Select.Item value={lang}>{LANGUAGE_NATIVE_NAMES[lang]}</Select.Item>
                  {/each}
                </Select.Group>
              </Select.Content>
            </Select.Root>
          </Field.Field>
        </Field.Set>
      </Field.Group>
    </Tabs.Content>

    <Tabs.Content value='appearance'>
      <Field.Group>
        <Field.Set class={settingsSetClass}>
          <Field.Field orientation='responsive' class={settingsRowClass}>
            <Field.Content>
              <Field.Title id='app-mode-title'>{$LL.settings.appearance.mode.label()}</Field.Title>
              <Field.Description id='app-mode-help'>
                {$LL.settings.appearance.mode.help()}
              </Field.Description>
            </Field.Content>
            <ToggleGroup.Root
              type='single'
              value={userPrefersMode.current}
              onValueChange={(v) => {
                if (v === 'light' || v === 'dark' || v === 'system')
                  setMode(v)
              }}
              id='app-mode'
              aria-labelledby='app-mode-title'
              aria-describedby='app-mode-help'
              class='w-full sm:w-auto sm:min-w-56'
            >
              {#each modes as mode (mode)}
                <ToggleGroup.Item value={mode} class='grow capitalize'>
                  {mode === 'system'
                    ? $LL.settings.appearance.mode.system({ mode: systemsCaption })
                    : $LL.settings.appearance.mode[mode]()}
                </ToggleGroup.Item>
              {/each}
            </ToggleGroup.Root>
          </Field.Field>
        </Field.Set>

        <Field.Set class={settingsSetClass}>
          <Field.Legend>{$LL.settings.appearance.themes.label()}</Field.Legend>
          <Field.Description>{$LL.settings.appearance.themes.help()}</Field.Description>
          <ThemeSelect mode='light' />
          <ThemeSelect mode='dark' />
        </Field.Set>
      </Field.Group>
    </Tabs.Content>

    <Tabs.Content value='tiles'>
      <Field.Group>
        <Field.Set class={settingsGroupSetClass}>
          <Field.Legend variant='label' id='grid-view-title'>
            {$LL.settings.tiles.gridView.label()}
          </Field.Legend>
          <Field.Description id='grid-view-help'>
            {$LL.settings.tiles.gridView.help()}
          </Field.Description>
          <RadioGroup.Root
            value={settings.gridView}
            disabled={command.busy}
            aria-labelledby='grid-view-title'
            aria-describedby='grid-view-help'
            onValueChange={(v) => {
              if (!isGridView(v))
                return
              setting({ gridView: v })
            }}
          >
            {#each gridViews as view (view)}
              <Field.Label for={`grid-view-${view}`}>
                <Field.Field orientation='horizontal' class={settingsRowClass}>
                  <Field.Content>
                    <Field.Title>{gridViewLabels[view]()}</Field.Title>
                    <Field.Description>
                      {gridViewHelp[view]()}
                    </Field.Description>
                  </Field.Content>
                  <RadioGroup.Item
                    value={view}
                    id={`grid-view-${view}`}
                    aria-label={gridViewLabels[view]()}
                  />
                </Field.Field>
              </Field.Label>
            {/each}
          </RadioGroup.Root>
        </Field.Set>

        <Field.Set class={settingsGroupSetClass}>
          <Field.Legend variant='label' id='tile-density-title'>
            {$LL.settings.tiles.density.label()}
          </Field.Legend>
          <Field.Description id='tile-density-help'>
            {$LL.settings.tiles.density.help()}
          </Field.Description>
          <RadioGroup.Root
            value={settings.density}
            disabled={command.busy}
            aria-labelledby='tile-density-title'
            aria-describedby='tile-density-help'
            onValueChange={(v) => {
              const density = DENSITY_VALUES.find(item => item === v)
              if (!density)
                return
              setting({ density })
            }}
          >
            {#each densities as density (density)}
              <Field.Label for={`tile-density-${density}`}>
                <Field.Field orientation='horizontal' class={settingsRowClass}>
                  <Field.Content>
                    <Field.Title>{densityLabels[density]()}</Field.Title>
                    <Field.Description>
                      {densityHelp[density]()}
                    </Field.Description>
                  </Field.Content>
                  <RadioGroup.Item
                    value={density}
                    id={`tile-density-${density}`}
                    aria-label={densityLabels[density]()}
                  />
                </Field.Field>
              </Field.Label>
            {/each}
          </RadioGroup.Root>
        </Field.Set>

        <Field.Set class={settingsSetClass}>
          <Field.Field orientation='horizontal' class={settingsRowClass}>
            <Field.Content>
              <Field.Label for='show-domains' id='show-domains-title'>
                {$LL.settings.tiles.showAddresses.label()}
              </Field.Label>
              <Field.Description id='show-domains-help'>
                {$LL.settings.tiles.showAddresses.help()}
              </Field.Description>
            </Field.Content>
            <Switch
              id='show-domains'
              aria-labelledby='show-domains-title'
              aria-describedby='show-domains-help'
              checked={settings.showDomains}
              disabled={command.busy}
              onCheckedChange={showDomains => setting({ showDomains })}
            />
          </Field.Field>
          <Field.Field orientation='horizontal' class={settingsRowClass}>
            <Field.Content>
              <Field.Label for='original-favicons' id='original-favicons-title'>
                {$LL.settings.tiles.originalFavicons.label()}
              </Field.Label>
              <Field.Description id='original-favicons-help'>
                {$LL.settings.tiles.originalFavicons.help()}
              </Field.Description>
            </Field.Content>
            <Switch
              id='original-favicons'
              aria-labelledby='original-favicons-title'
              aria-describedby='original-favicons-help'
              checked={settings.originalFavicons}
              disabled={command.busy}
              onCheckedChange={originalFavicons => setting({ originalFavicons })}
            />
          </Field.Field>
        </Field.Set>

        <Field.Set class={settingsSetClass}>
          <Field.Field orientation='responsive' class={settingsRowClass}>
            <Field.Content>
              <Field.Title id='reset-layouts-title'>
                {$LL.settings.tiles.resetLayouts.label()}
              </Field.Title>
              <Field.Description
                id='reset-layouts-help'
                aria-live={confirmReset ? 'polite' : undefined}
              >
                {layoutsHelp}
              </Field.Description>
            </Field.Content>
            <div class='flex items-center gap-2'>
              {#if confirmReset}
                <Button variant='ghost' id='reset-layouts-cancel' onclick={cancelConfirmation}>
                  {$LL.dialogs.cancel()}
                </Button>
                <Button
                  variant='default'
                  disabled={command.busy}
                  aria-describedby='reset-layouts-help'
                  onclick={() => send({ type: 'layout.reset' })}
                >
                  {$LL.settings.tiles.resetLayouts.label()}
                </Button>
              {:else}
                <Button
                  variant='secondary'
                  id='reset-layouts'
                  onclick={() => (confirmReset = true)}
                >
                  {$LL.settings.tiles.resetLayouts.label()}
                </Button>
              {/if}
            </div>
          </Field.Field>
        </Field.Set>
      </Field.Group>
    </Tabs.Content>

    <Tabs.Content value='background'>
      <BackgroundSettings />
    </Tabs.Content>

    <Tabs.Content value='advanced'>
      <Field.Group>
        <PerformanceSettings
          background={settings.background}
          busy={command.busy}
          onchange={patch => void setting({
            background: patchBackground(settings.background, patch),
          })}
        />

        <Field.Set class={settingsSetClass}>
          <Field.Field orientation='responsive' class={settingsRowClass}>
            <Field.Content>
              <Field.Title id='factory-reset-title'>
                {$LL.settings.advanced.factoryReset.label()}
              </Field.Title>
              <Field.Description
                id='factory-reset-help'
                aria-live={confirmFactory ? 'polite' : undefined}
              >
                {factoryHelp}
              </Field.Description>
            </Field.Content>
            <div class='flex items-center gap-2'>
              {#if confirmFactory}
                <Button
                  variant='ghost'
                  id='factory-reset-cancel'
                  disabled={command.busy}
                  onclick={cancelConfirmation}
                >
                  {$LL.dialogs.cancel()}
                </Button>
                <Button
                  variant='destructive'
                  disabled={command.busy}
                  aria-describedby='factory-reset-help'
                  onclick={() => send({ type: 'factory.reset' })}
                >
                  {$LL.settings.advanced.factoryReset.label()}
                </Button>
              {:else}
                <Button
                  variant='secondary'
                  id='factory-reset'
                  disabled={command.busy}
                  onclick={() => (confirmFactory = true)}
                >
                  {$LL.settings.advanced.factoryReset.label()}
                </Button>
              {/if}
            </div>
          </Field.Field>
        </Field.Set>
      </Field.Group>
    </Tabs.Content>
  </div>
</Tabs.Root>

<DialogError error={command.error} />

{#if isPreview}
  <div class='shrink-0 rounded-sm border-t-border bg-background p-4'>
    <span class='text-xs tracking-widest text-(--muted-foreground)'>{$LL.settings.demo.title()}</span>
    <p class='mt-2.25 mb-3.25 text-xs/relaxed text-(--muted-foreground)'>
      {$LL.settings.demo.text()}
    </p>
    {#if confirmPreview}
      <Button id='confirm-demo-reset' disabled={command.busy} onclick={resetPreview}>
        {$LL.settings.demo.confirm()}
      </Button>
    {:else}
      <button
        id='restore-sample'
        class='bg-transparent p-0 text-xs text-(--primary)'
        onclick={() => (confirmPreview = true)}
      >
        {$LL.settings.demo.restore()}
      </button>
    {/if}
  </div>
{/if}
