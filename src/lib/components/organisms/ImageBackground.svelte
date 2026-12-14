<script lang='ts'>

  import type { ImageBackgroundSettings } from '$lib/config'
  import { isMediaKey } from '$lib/background-image'
  import { BACKGROUND_DEFAULTS } from '$lib/config'
  import { loadBackgroundMedia } from '$lib/media-store'
  import { untrack } from 'svelte'

  interface Props {
    src?: string
    color?: string
    fit?: 'cover' | 'contain' | 'fill'
    opacity?: number
    scrollProgress?: number
    parallax?: boolean
    parallaxZoom?: ImageBackgroundSettings['parallaxZoom']
    reducedMotion?: boolean
    onerror?: () => void
  }

  const {
    src = '',
    color,
    fit = BACKGROUND_DEFAULTS.image.fit,
    opacity = BACKGROUND_DEFAULTS.image.opacity,
    scrollProgress = 0,
    parallax = BACKGROUND_DEFAULTS.image.parallax,
    parallaxZoom = BACKGROUND_DEFAULTS.image.parallaxZoom,
    reducedMotion = false,
    onerror,
  }: Props = $props()

  let failed = $state(false)
  let mediaUrl = $state<string | null>(null)
  const srcKey = $derived(src)
  let lastSrc = untrack(() => srcKey)
  $effect(() => {
    if (srcKey !== lastSrc) {
      lastSrc = srcKey
      failed = false
    }
  })

  function reportError(): void {
    failed = true
    onerror?.()
  }

  $effect(() => {
    const current = srcKey
    if (!isMediaKey(current)) {
      mediaUrl = null
      return
    }
    let revoked = false
    let objectUrl: string | null = null
    loadBackgroundMedia(current)
      .then((blob) => {
        if (revoked)
          return
        if (!blob) {
          reportError()
          return
        }
        objectUrl = URL.createObjectURL(blob)
        mediaUrl = objectUrl
      })
      .catch(() => {
        if (revoked)
          return
        reportError()
      })
    return () => {
      revoked = true
      if (objectUrl)
        URL.revokeObjectURL(objectUrl)
      mediaUrl = null
    }
  })

  const displaySrc = $derived(isMediaKey(src)
    ? mediaUrl
    : (src || null))

  const parallaxActive = $derived(parallax && !reducedMotion && src !== '' && !failed)
  const shift = $derived((0.5 - scrollProgress) * ((parallaxZoom - 1) / parallaxZoom) * 100)
</script>

<div
  class='pointer-events-none absolute inset-0 -z-1'
  style:background={color}
  style:--parallax-zoom={parallaxZoom}
  aria-hidden='true'
>
  {#if displaySrc && !failed}
    <img
      src={displaySrc}
      alt=''
      aria-hidden='true'
      draggable='false'
      referrerpolicy='no-referrer'
      fetchpriority='high'
      decoding='sync'
      class={[
        'absolute inset-y-0 object-center',
        parallaxActive
          ? `
            left-[calc((1-var(--parallax-zoom))*50%)] h-full
            w-[calc(var(--parallax-zoom)*100%)] max-w-none will-change-transform
          `
          : 'inset-x-0 size-full',
      ]}
      style:object-fit={fit}
      style:opacity={opacity}
      style:transform={parallaxActive
        ? `translate3d(${shift}%, 0, 0)`
        : undefined}
      onerror={reportError}
    />
  {/if}
</div>
