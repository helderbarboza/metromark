<script lang='ts'>
  import type { Component } from 'svelte'
  import { getTheme } from '$lib/themes.js'
  import { onMount, tick } from 'svelte'

  interface StoryResult { Component?: Component, props?: Record<string, unknown> }

  const { story, theme }: { story: StoryResult, theme: string } = $props()

  let mounted = false
  async function applyTheme(value: string) {
    await tick()
    if (!mounted)
      return
    const entry = getTheme(value) ?? getTheme('catppuccin-mocha')
    if (!entry)
      return
    const root = document.documentElement
    root.setAttribute('data-theme', entry.name)
    root.style.colorScheme = entry.mode
    root.classList.toggle('dark', entry.mode === 'dark')
  }

  onMount(() => {
    mounted = true
    applyTheme(theme)
  })

  $effect(() => {
    void theme
    if (mounted)
      applyTheme(theme)
  })
</script>

<story.Component {...story.props} />
