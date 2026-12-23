<script lang='ts'>
  import LL from '$i18n/i18n-svelte'
  import { Button } from '$lib/components/ui/button'
  import { shaderMetrics } from '$lib/shaders/metrics.svelte'

  interface Props {
    reducedMotion: boolean
    onmanage: () => void
  }

  const { reducedMotion, onmanage }: Props = $props()

  const status = $derived.by(() => {
    const metrics = shaderMetrics.current
    if (!metrics)
      return $LL.settings.advanced.performance.metrics.none()
    if (reducedMotion || metrics.level === 'frozen')
      return $LL.settings.background.shader.status.paused()
    const quality = metrics.quality === 'motion'
      ? $LL.settings.advanced.performance.priority.frameRate()
      : $LL.settings.advanced.performance.priority.resolution()
    return $LL.settings.background.shader.status.running({
      fps: metrics.fps.toFixed(0),
      quality,
    })
  })
</script>

<div
  class='
    flex flex-wrap items-center gap-x-2 gap-y-1 p-4 text-xs text-(--muted-foreground)
  '
>
  <span>{status}</span>
  <Button
    variant='link'
    size='sm'
    class='h-auto p-0 text-xs'
    onclick={onmanage}
  >
    {$LL.settings.background.shader.status.manage()}
  </Button>
</div>
