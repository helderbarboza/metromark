<script lang='ts'>
  import type { Settings } from '$lib/config'
  import type { Command } from '$lib/types'
  import type { TransitionConfig } from 'svelte/transition'
  import LL from '$i18n/i18n-svelte'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import SettingsDialog from '$lib/components/organisms/editor/SettingsDialog.svelte'
  import { Button } from '$lib/components/ui/button'
  import { prefersReducedMotion } from '$lib/reduced-motion'
  import { tick } from 'svelte'
  import { cubicOut } from 'svelte/easing'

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

  function drawerSlide(_node: Element): TransitionConfig {
    return {
      duration: prefersReducedMotion.current ? 0 : 300,
      easing: cubicOut,
      css: (t, u) => `margin-right: calc(var(--settings-width) * -${u}); opacity: ${t};`,
    }
  }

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

{#if open}
  <aside
    bind:this={drawer}
    transition:drawerSlide
    class='
      flex h-dvh w-(--settings-width) shrink-0 flex-col overflow-hidden border-l
      border-(--border) bg-(--card) text-(--foreground) shadow-(--shadow)
      [--settings-width:min(48rem,calc(100vw-4rem))]
      max-xl:[--settings-width:min(40rem,calc(100vw-4rem))]
      max-lg:[--settings-width:min(32rem,calc(100vw-3rem))]
      max-md:[--settings-width:min(26rem,calc(100vw-2rem))]
      max-sm:[--settings-width:100vw]
    '
    aria-label={$LL.settings.title()}
    onintrostart={() => {
      drawer?.removeAttribute('aria-hidden')
      drawer?.removeAttribute('inert')
    }}
    onoutrostart={() => {
      drawer?.setAttribute('aria-hidden', 'true')
      drawer?.setAttribute('inert', '')
    }}
  >

    {#if settings}
      <header
        class='
          flex shrink-0 items-start justify-between gap-2.5 border-b border-(--border)
          px-4 pt-7.25 pb-5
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
{/if}
