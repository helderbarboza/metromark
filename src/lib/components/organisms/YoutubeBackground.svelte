<script lang='ts'>

  import type { YoutubeBackgroundSettings } from '$lib/config'
  import { BACKGROUND_DEFAULTS } from '$lib/config'
  import { createPlaylistCursorStore } from '$lib/playlist-cursor'
  import { parseYouTubeBackgroundTarget } from '$lib/youtube'
  import { YoutubeBackgroundBridge } from '$lib/youtube-bridge'
  import { untrack } from 'svelte'

  interface Props {
    src?: string
    fit?: YoutubeBackgroundSettings['fit']
    opacity?: YoutubeBackgroundSettings['opacity']
    scrollProgress?: number
    parallax?: YoutubeBackgroundSettings['parallax']
    parallaxZoom?: YoutubeBackgroundSettings['parallaxZoom']
    playbackRate?: YoutubeBackgroundSettings['playbackRate']
    paused?: YoutubeBackgroundSettings['paused']
    playlistOrder?: YoutubeBackgroundSettings['playlistOrder']
    color?: string
    reducedMotion?: boolean
    onerror?: () => void
  }

  const {
    src = '',
    fit = BACKGROUND_DEFAULTS.youtube.fit,
    opacity = BACKGROUND_DEFAULTS.youtube.opacity,
    scrollProgress = 0,
    parallax = BACKGROUND_DEFAULTS.youtube.parallax,
    parallaxZoom = BACKGROUND_DEFAULTS.youtube.parallaxZoom,
    playbackRate = BACKGROUND_DEFAULTS.youtube.playbackRate,
    paused = BACKGROUND_DEFAULTS.youtube.paused,
    playlistOrder = BACKGROUND_DEFAULTS.youtube.playlistOrder,
    color,
    reducedMotion = false,
    onerror,
  }: Props = $props()

  let frame = $state<HTMLIFrameElement | null>(null)
  const target = $derived(parseYouTubeBackgroundTarget(src))
  const videoId = $derived(target?.kind === 'video'
    ? target.videoId
    : null)
  const playlistId = $derived(target?.kind === 'playlist'
    ? target.playlistId
    : null)
  let started = $state(false)
  const effectivePaused = $derived(paused || reducedMotion)
  const ASPECT_W = 'calc(100dvh * 16 / 9)'
  const ASPECT_H = 'calc(100cqw * 9 / 16)'
  const BASE_BOX = {
    cover: { width: `max(100cqw, ${ASPECT_W})`, height: `max(100dvh, ${ASPECT_H})` },
    contain: { width: `min(100cqw, ${ASPECT_W})`, height: `min(100dvh, ${ASPECT_H})` },
    fill: { width: '100cqw', height: '100dvh' },
  } as const
  const parallaxActive = $derived(parallax === true && !reducedMotion && target !== null)
  const zoom = $derived(parallaxActive ? parallaxZoom : 1)
  function parallaxShift(progress: number, scale: number): number {
    return (0.5 - progress) * ((scale - 1) / scale) * 100
  }
  const shift = $derived(parallaxShift(scrollProgress, zoom))
  const boxSize = $derived.by(() => {
    const base = BASE_BOX[fit]
    return {
      width: zoom === 1
        ? base.width
        : `calc(${base.width} * ${zoom})`,
      height: zoom === 1
        ? base.height
        : `calc(${base.height} * ${zoom})`,
    }
  })
  const boxTransform = $derived(
    parallaxActive
      ? `translate3d(calc(-50% + ${shift}%), -50%, 0)`
      : 'translate3d(-50%, -50%, 0)',
  )

  let bridge: YoutubeBackgroundBridge | null = null
  const playlistCursor = createPlaylistCursorStore()

  $effect(() => {
    const id = videoId
    const list = playlistId
    const el = frame
    const source: { videoId: string } | { playlistId: string } | null
      = list !== null
        ? { playlistId: list }
        : id !== null
        ? { videoId: id }
        : null
    if (!el || source === null) {
      bridge = null
      return
    }
    let errorReported = false
    const current = new YoutubeBackgroundBridge(el, {
      ...source,
      loopMode: 'native',
      autoplay: !reducedMotion && !untrack(() => paused),
      playlistOrder: untrack(() => playlistOrder),
      playlistCursor,
      playbackRate: untrack(() => playbackRate),
      onEvent: (snapshot) => {
        if (snapshot.state === 'playing'
          || snapshot.state === 'cued'
          || snapshot.state === 'paused') {
          started = true
        }
        const handshakeExhausted = !snapshot.apiReady && snapshot.attempt === '3/3'
        const cannotPlay = snapshot.error !== null || (handshakeExhausted && !effectivePaused)
        if (cannotPlay && !errorReported) {
          errorReported = true
          onerror?.()
        }
      },
    })
    bridge = current
    current.mount()
    return () => {
      current.unmount()
      if (bridge === current)
        bridge = null
    }
  })

  $effect(() => {
    bridge?.setPlaybackRate(playbackRate)
  })

  $effect(() => {
    if (effectivePaused)
      bridge?.pause()
    else
      bridge?.play()
  })

</script>

<div
  aria-hidden='true'
  class='
    group/bg @container pointer-events-none absolute inset-0 -z-1 overflow-hidden
    bg-background
    **:pointer-events-none!
  '
  style:background={color}
>
  {#if target}
    <div
      class='absolute top-1/2 left-1/2 overflow-hidden transition-opacity duration-150'
      style:width={boxSize.width}
      style:height={boxSize.height}
      style:transform={boxTransform}
      style:opacity={started ? opacity : 0}
    >
      <iframe
        bind:this={frame}
        title=""
        tabindex='-1'
        class='absolute inset-0 size-full zoom-1 border-0'
        allow='autoplay; encrypted-media; picture-in-picture'
        referrerpolicy='strict-origin-when-cross-origin'
      ></iframe>
    </div>
  {/if}
</div>
