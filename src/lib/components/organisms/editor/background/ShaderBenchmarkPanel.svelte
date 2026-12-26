<script lang='ts'>
  import LL from '$i18n/i18n-svelte'

  import Icon from '$lib/components/atoms/Icon.svelte'
  import { Button } from '$lib/components/ui/button'
  import { shaderList } from '$lib/shaders'
  import { BENCHMARK_LEVELS } from '$lib/shaders/benchmark'
  import { BENCHMARK_PRESENTATION } from '$lib/shaders/benchmark-ui'
  import {
    cancelShaderBenchmarks,
    runShaderBenchmarks,
    shaderBenchmark,
  } from '$lib/shaders/benchmark.svelte'
  import { cn } from '$lib/utils'

  interface Props {
    busy: boolean
  }

  const { busy }: Props = $props()

  const SHADERS = shaderList
  const currentBenchmarkName = $derived(
    shaderBenchmark.currentShaderId === null
      ? null
      : (SHADERS.find(item => item.id === shaderBenchmark.currentShaderId)?.name ?? null),
  )
</script>

<div class='border-t border-(--border) p-1.5'>
  <div class='flex flex-wrap items-center justify-between gap-2 p-4'>
    <Button
      variant='secondary'
      size='sm'
      class='h-8'
      disabled={busy}
      onclick={() => (shaderBenchmark.running
        ? cancelShaderBenchmarks()
        : void runShaderBenchmarks())}
    >
      <Icon name={shaderBenchmark.running ? 'close' : 'gauge'} class='size-3.5' />
      {shaderBenchmark.running
        ? $LL.dialogs.cancel()
        : shaderBenchmark.hasResults()
        ? $LL.settings.background.shader.benchmark.rerun()
        : $LL.settings.background.shader.benchmark.run()}
    </Button>
  </div>
  <p class='mt-1.5 px-4 text-xs/relaxed text-(--muted-foreground)'>
    {$LL.settings.background.shader.benchmark.description()}
  </p>
  <div
    class='
      mx-4 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 text-xs
      text-(--muted-foreground)
    '
  >
    {#each BENCHMARK_LEVELS as level (level)}
      <span class='flex items-center gap-1'>
        <Icon name={BENCHMARK_PRESENTATION[level].icon} class={cn('size-3', BENCHMARK_PRESENTATION[level].class)} />
        {$LL.benchmarkLevels[level]()}
      </span>
    {/each}
  </div>
  <div aria-live='polite' class='px-4 pb-3 text-xs text-(--muted-foreground)'>
    {#if shaderBenchmark.running && currentBenchmarkName !== null}
      {$LL.settings.background.shader.benchmark.testing({
        current: shaderBenchmark.done + 1,
        total: shaderBenchmark.total,
        name: currentBenchmarkName,
      })}
    {:else if shaderBenchmark.cancelled}
      {$LL.settings.background.shader.benchmark.cancelled()}
    {:else if shaderBenchmark.failure !== null}
      <span class='text-(--destructive)'>{shaderBenchmark.failure}</span>
    {/if}
  </div>
</div>
