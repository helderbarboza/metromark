<script lang='ts'>
  import type { ShaderBackgroundSettings } from '$lib/config'
  import type { ShaderDefinition } from '$lib/shaders'
  import type { ShaderMetrics } from '$lib/shaders/metrics.svelte'
  import type { ShaderPipeline } from '$lib/shaders/pipeline'
  import type { QualityPreference } from '$lib/shaders/quality'
  import { BACKGROUND_DEFAULTS } from '$lib/config'
  import { FrameHealth } from '$lib/shaders/health'
  import { publishMetrics } from '$lib/shaders/metrics.svelte'
  import { createPipeline, getContext } from '$lib/shaders/pipeline'
  import {
    isFrozen,
    loadFloor,
    nextLoad,
    solveQuality,
  } from '$lib/shaders/quality'
  import { untrack } from 'svelte'

  interface Props {
    reducedMotion?: boolean
    shader: ShaderDefinition
    color?: string
    speed?: number
    targetFps?: number
    opacity?: number
    renderScale?: number
    quality?: QualityPreference
    animated?: boolean
    metrics?: boolean
    onstruggle?: () => void
    mouseInteraction?: boolean
    scrollProgress?: number
    parallax?: boolean
    parallaxZoom?: ShaderBackgroundSettings['parallaxZoom']
  }

  const {
    reducedMotion = false,
    shader,
    color,
    speed = BACKGROUND_DEFAULTS.shader.speed,
    targetFps = BACKGROUND_DEFAULTS.shader.targetFps,
    opacity = BACKGROUND_DEFAULTS.shader.opacity,
    renderScale,
    quality = BACKGROUND_DEFAULTS.shader.quality,
    animated = true,
    metrics = true,
    onstruggle,
    mouseInteraction = BACKGROUND_DEFAULTS.shader.mouseInteraction,
    scrollProgress = 0,
    parallax = BACKGROUND_DEFAULTS.shader.parallax,
    parallaxZoom = BACKGROUND_DEFAULTS.shader.parallaxZoom,
  }: Props = $props()

  const parallaxActive = $derived(parallax === true && !reducedMotion)
  const zoom = $derived(parallaxActive
    ? (parallaxZoom ?? BACKGROUND_DEFAULTS.shader.parallaxZoom)
    : 1)
  const shift = $derived((0.5 - scrollProgress) * ((zoom - 1) / zoom) * 100)

  const mouseState = {
    enabled: untrack(() => mouseInteraction),
  }
  $effect(() => {
    mouseState.enabled = mouseInteraction
  })

  const animState = {
    enabled: untrack(() => animated),
  }
  $effect(() => {
    animState.enabled = animated
  })

  const effectiveScale = $derived(
    renderScale ?? shader.renderScale ?? BACKGROUND_DEFAULTS.shader.renderScale,
  )
  const limits = {
    fps: untrack(() => targetFps),
    scale: untrack(() => effectiveScale),
  }
  let livePipeline: ShaderPipeline | null = null
  let resetAdaptive: (() => void) | null = null
  $effect(() => {
    const fps = targetFps
    const scale = effectiveScale
    const scaleChanged = limits.scale !== scale
    limits.fps = fps
    limits.scale = scale
    if (scaleChanged) {
      livePipeline?.setScale(scale)
      resetAdaptive?.()
    }
  })

  let canvas = $state<HTMLCanvasElement | null>(null)
  let failed = $state(false)
  const motion = $derived(reducedMotion)

  $effect(() => {
    const element = canvas
    const paused = motion
    const definition = shader
    if (!element)
      return

    const context = getContext(element)
    if (!context) {
      console.error('[shader-background] WebGL is unavailable; showing the base color only.')
      failed = true
      return
    }
    if (context.gl.isContextLost()) {
      console.error('[shader-background] The WebGL context is lost; showing the base color only.')
      failed = true
      return
    }

    failed = false

    const cleanups: Array<() => void> = []
    try {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
      const pipeline = createPipeline({
        gl: context.gl,
        webgl2: context.webgl2,
        canvas: element,
        definition,
        renderSize: currentScale => ({
          width: Math.max(1, Math.round(element.clientWidth * pixelRatio * currentScale)),
          height: Math.max(1, Math.round(element.clientHeight * pixelRatio * currentScale)),
        }),
        initialScale: limits.scale,
        paused,
        redrawOnImage: paused || limits.fps < 0,
        mouseState,
      })
      cleanups.push(() => pipeline.dispose())
      livePipeline = pipeline
      cleanups.push(() => {
        if (livePipeline === pipeline)
          livePipeline = null
        resetAdaptive = null
      })

      const health = new FrameHealth()
      const scale0 = () => limits.scale
      const fps0 = () => Math.min(limits.fps > 0
        ? limits.fps
        : 60, 60)
      const preference = quality
      let load = 1
      let frozen = false
      let cooldownUntil = 0
      let healthySince = 0
      let lastPublish = 0
      let contextLosses = 0
      resetAdaptive = () => {
        load = 1
        frozen = false
        cooldownUntil = 0
        healthySince = 0
        health.reset()
      }
      let animationFrame = 0
      let elapsed = 0
      let lastTime = 0
      let lastRender = 0
      let staticRendered = false
      let appliedMouseEnabled = mouseState.enabled

      const frame = (now: number) => {
        animationFrame = requestAnimationFrame(frame)
        const delta = lastTime === 0
          ? 0
          : (now - lastTime) / 1000
        lastTime = now
        if (!animState.enabled) {
          if (!staticRendered) {
            pipeline.renderFrame(paused ? 0 : elapsed)
            staticRendered = true
          }
          return
        }
        elapsed += delta * speed
        health.push(now, !frozen)
        const verdict = health.verdict()
        if (!frozen && verdict === 'struggling' && now >= cooldownUntil) {
          const floor = loadFloor(preference, scale0(), fps0())
          load = nextLoad(load, 'decrease', floor)
          const solution = solveQuality(
            preference,
            load,
            scale0(),
            fps0(),
            health.displayHz() || 60,
          )
          pipeline.setScale(solution.scale)
          cooldownUntil = now + 10000
          healthySince = 0
          if (isFrozen(load, preference, scale0(), fps0())) {
            frozen = true
            onstruggle?.()
          }
        }
        if (!frozen && verdict === 'ok' && cooldownUntil > 0 && now >= cooldownUntil) {
          if (healthySince === 0)
            healthySince = now
          if (now - healthySince >= 10000) {
            const floor = loadFloor(preference, scale0(), fps0())
            load = nextLoad(load, 'increase', floor)
            const solution = solveQuality(
              preference,
              load,
              scale0(),
              fps0(),
              health.displayHz() || 60,
            )
            pipeline.setScale(solution.scale)
            healthySince = now
          }
        }
        if (metrics && now - lastPublish >= 500) {
          lastPublish = now
          const stats = health.stats()
          const snapshot: ShaderMetrics = {
            shader: definition.id,
            fps: stats?.fps ?? 0,
            frameMs: stats?.frameMs ?? 0,
            worstMs: stats?.worstMs ?? 0,
            nominalMs: health.displayHz() > 0
              ? 1000 / health.displayHz()
              : 16.67,
            scale: pipeline.currentScale(),
            quality: preference,
            level: frozen
              ? 'frozen'
              : load < 0.99
              ? 'reduced'
              : 'full',
            targetFps: fps0(),
          }
          publishMetrics(snapshot)
        }
        if (frozen) {
          if (!staticRendered) {
            pipeline.renderFrame(paused ? 0 : elapsed)
            staticRendered = true
          }
          return
        }
        staticRendered = false
        if (appliedMouseEnabled !== mouseState.enabled) {
          appliedMouseEnabled = mouseState.enabled
          if (limits.fps < 0) {
            pipeline.renderFrame(elapsed)
            staticRendered = true
          }
        }
        if (limits.fps < 0) {
          if (!staticRendered) {
            pipeline.renderFrame(elapsed)
            staticRendered = true
          }
          return
        }
        const fpsCap = limits.fps
        if (fpsCap > 0) {
          if (now - lastRender < 1000 / fpsCap - 1)
            return
          lastRender = now
        }
        pipeline.renderFrame(elapsed)
      }

      const startAnimation = () => {
        if (animationFrame !== 0)
          return
        lastTime = 0
        lastRender = 0
        animationFrame = requestAnimationFrame(frame)
      }

      const stopAnimation = () => {
        if (animationFrame === 0)
          return
        cancelAnimationFrame(animationFrame)
        animationFrame = 0
      }
      cleanups.push(stopAnimation)

      if (pipeline.hasMouse) {
        const handlePointerMove = (event: PointerEvent) => pipeline.pointer.move(event)
        const handlePointerDown = (event: PointerEvent) => pipeline.pointer.down(event)
        const handlePointerUp = () => pipeline.pointer.up()
        window.addEventListener('pointermove', handlePointerMove, { passive: true })
        window.addEventListener('pointerdown', handlePointerDown, { passive: true })
        window.addEventListener('pointerup', handlePointerUp, { passive: true })
        cleanups.push(() => {
          window.removeEventListener('pointermove', handlePointerMove)
          window.removeEventListener('pointerdown', handlePointerDown)
          window.removeEventListener('pointerup', handlePointerUp)
        })
      }

      const observer = new ResizeObserver(() => pipeline.resize())
      observer.observe(element)
      cleanups.push(() => observer.disconnect())

      const handleVisibility = () => {
        if (document.hidden)
          return
        lastTime = 0
        lastRender = 0
        health.reset()
        health.deferWarmup(performance.now(), 500)
      }
      document.addEventListener('visibilitychange', handleVisibility)
      cleanups.push(() => document.removeEventListener('visibilitychange', handleVisibility))

      const handleContextLost = (event: Event) => {
        event.preventDefault()
        contextLosses++
        if (contextLosses >= 2)
          onstruggle?.()
      }
      element.addEventListener('webglcontextlost', handleContextLost)
      cleanups.push(() => element.removeEventListener('webglcontextlost', handleContextLost))

      if (paused) {
        stopAnimation()
        pipeline.renderFrame(0)
      }
      else {
        if (!animState.enabled && (definition.passes?.length ?? 0) > 0) {
          const warmFrames = 24
          for (let i = 1; i <= warmFrames; i++)
            pipeline.renderFrame(i / 30)
          elapsed = warmFrames / 30
        }
        startAnimation()
      }

      return () => {
        while (cleanups.length > 0)
          cleanups.pop()?.()
        if (metrics)
          publishMetrics(null)
      }
    }
    catch (error) {
      while (cleanups.length > 0)
        cleanups.pop()?.()
      failed = true
      console.error(`[shader-background] Unable to render the "${definition.id}" shader.`, error)
    }
  })
</script>

<div
  class='pointer-events-none absolute inset-0 -z-1'
  style:background={color}
  aria-hidden='true'
>
  <canvas
    bind:this={canvas}
    class={parallaxActive
      ? `
        absolute inset-y-0 left-[calc((1-var(--parallax-zoom))*50%)] h-full
        w-[calc(var(--parallax-zoom)*100%)] max-w-none will-change-transform
      `
      : 'absolute inset-0 size-full'}
    style:--parallax-zoom={zoom}
    style:opacity={failed ? 0 : opacity}
    style:transform={parallaxActive
      ? `translate3d(${shift}%, 0, 0)`
      : undefined}
    aria-hidden='true'
  ></canvas>
</div>
