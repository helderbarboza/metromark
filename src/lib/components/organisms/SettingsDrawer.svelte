<script lang='ts'>
  import type { Settings } from '$lib/config'
  import type { Command } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import SettingsDialog from '$lib/components/organisms/editor/SettingsDialog.svelte'
  import { Button } from '$lib/components/ui/button'
  import { tick } from 'svelte'

  interface Props {
    open: boolean
    settings: Settings | undefined
    oncommand: (command: Command) => Promise<boolean>
    onclose: () => void
    onresetpreview?: () => Promise<void>
  }

  const { open, settings, oncommand, onclose, onresetpreview }: Props = $props()

  let drawer = $state<HTMLElement | null>(null)
  let opener: HTMLElement | null = null

  $effect(() => {
    if (open) {
      opener = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
      void tick().then(() => {
        const selected = drawer?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
          ?? drawer?.querySelector<HTMLElement>('[role="tab"]')
        selected?.focus({ preventScroll: true })
      })
    }
    else if (opener) {
      opener.focus({ preventScroll: true })
      opener = null
    }
  })
</script>

<aside
  bind:this={drawer}
  class={[
    `flex h-dvh w-(--settings-width) shrink-0 flex-col overflow-hidden
    border-l border-(--border) bg-(--card) text-(--foreground) shadow-(--shadow)
    [--settings-width:min(40rem,calc(100vw_-_4rem))] max-sm:[--settings-width:100vw]
    transition-[margin-right,opacity] duration-300
    will-change-[margin-right,opacity] motion-reduce:transition-none`,
    !open && '-mr-(--settings-width) opacity-0 pointer-events-none',
  ].filter(Boolean).join(' ')}
  style='--settings-width: min(40rem, calc(100vw - 4rem))'
  aria-label={$LL.settings.title()}
  aria-hidden={!open}
  inert={!open}
>

  {#if settings}
    <header
      class='
        flex shrink-0 items-start justify-between gap-2.5 border-b border-(--border) px-4
        pt-7.25 pb-5
      '
    >
      <h2 class='m-0 text-2xl font-normal tracking-tighter'>
        {$LL.settings.title()}
      </h2>
      <Button
        class='-mr-1.75'
        size='icon'
        variant='ghost'
        title={$LL.settings.close()}
        aria-label={$LL.settings.close()}
        onclick={onclose}
      >
        <Icon name='close' size={18} />
      </Button>
    </header>
    <div class='flex min-h-0 flex-1 flex-col'>
      <SettingsDialog
        {settings}
        {oncommand}
        {onclose}
        {onresetpreview}
      />
    </div>
  {/if}

</aside>
