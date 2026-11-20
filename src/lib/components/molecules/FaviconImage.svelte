<script lang='ts'>
  import FaviconIcon from '$lib/components/atoms/FaviconIcon.svelte'
  import { SETTINGS_DEFAULTS } from '$lib/config'
  import { loadConvertedFavicon, loadFavicon } from '$lib/favicon-cache'
  import { isFaviconEligible } from '$lib/icon-sources'
  import { getWorkspace, hasWorkspace } from '$lib/workspace-context'

  interface Props {
    pageUrl: string
    tint: string
    class?: string
  }

  const {
    pageUrl,
    tint,
    class: className = '',
  }: Props = $props()

  type IconState
    = | { status: 'pending' }
      | { status: 'ready', dataUrl: string }
      | { status: 'failed' }

  const readWorkspace = hasWorkspace()
    ? getWorkspace()
    : undefined
  const originalFavicons = $derived(
    readWorkspace?.().originalFavicons ?? SETTINGS_DEFAULTS.originalFavicons,
  )

  const keyOf = (url: string, shade: string, original: boolean) =>
    `${url} ${original ? 'original' : shade}`
  let state = $state<IconState>({ status: 'pending' })
  let currentKey: string | null = null

  $effect(() => {
    const original = originalFavicons
    const key = keyOf(pageUrl, tint, original)
    if (key === currentKey)
      return
    currentKey = key
    state = { status: 'pending' }
    let stale = false
    const task = async () => {
      if (import.meta.env.METROMARK_PREVIEW) {
        try {
          const { demoFaviconFor } = await import('$lib/demo-favicons')
          const demo = demoFaviconFor(pageUrl)
          if (demo !== undefined)
            return demo
        }
        catch (error) {
          console.warn('Bundled demo favicon lookup failed; using the default fallback.', error)
        }
        // Host not in the bundle: resolve it live so edited demo bookmarks
        // get their icon without re-running the favicon generator. The
        // s2 endpoint always serves an image; Google sees only the host.
        if (isFaviconEligible(pageUrl)) {
          try {
            const host = new URL(pageUrl.trim()).hostname
            return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`
          }
          catch {
          // Fall through to the default fallback.
          }
        }
      }
      return original
        ? loadFavicon(pageUrl)
        : loadConvertedFavicon(pageUrl, tint)
    }
    task().then(
      (dataUrl) => {
        if (!stale)
          state = { status: 'ready', dataUrl }
      },
      () => {
        if (!stale)
          state = { status: 'failed' }
      },
    )
    return () => {
      stale = true
    }
  })
</script>

<FaviconIcon
  status={state.status}
  src={state.status === 'ready'
    ? state.dataUrl
    : undefined}
  class={className}
/>
