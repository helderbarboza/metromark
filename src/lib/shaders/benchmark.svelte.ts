import type { ShaderBenchmarkResult } from './benchmark'
import { getT } from '$lib/locale'
import { SvelteMap } from 'svelte/reactivity'
import { benchmarkShader } from './benchmark'
import { shaderList } from './index'

export type { ShaderBenchmarkResult } from './benchmark'

const BENCHMARK_SHADERS = shaderList

const results = new SvelteMap<string, ShaderBenchmarkResult>()
let running = $state(false)
let done = $state(0)
let total = $state(0)
let currentShaderId = $state<string | null>(null)
let failure = $state<string | null>(null)
let cancelled = $state(false)
let activeRun: AbortController | null = null

export const shaderBenchmark = {
  get running() {
    return running
  },
  get done() {
    return done
  },
  get total() {
    return total
  },
  get currentShaderId() {
    return currentShaderId
  },
  get failure() {
    return failure
  },
  get cancelled() {
    return cancelled
  },
  hasResults(): boolean {
    return results.size > 0
  },
  resultFor(shaderId: string): ShaderBenchmarkResult | null {
    return results.get(shaderId) ?? null
  },
}

/** Cancel the in-flight run, if any. Shaders already measured keep their results. */
export function cancelShaderBenchmarks(): void {
  activeRun?.abort()
}

export async function runShaderBenchmarks(): Promise<void> {
  if (running)
    return
  const controller = new AbortController()
  activeRun = controller
  running = true
  cancelled = false
  failure = null
  done = 0
  total = BENCHMARK_SHADERS.length
  results.clear()
  let failedCount = 0
  for (const definition of BENCHMARK_SHADERS) {
    if (controller.signal.aborted)
      break
    currentShaderId = definition.id
    const result = await benchmarkShader(definition, { signalCheckedBetweenFramesOnly: controller.signal })
    if (controller.signal.aborted)
      break
    if (result === null)
      break
    if (result.status === 'failed')
      failedCount++
    results.set(definition.id, result)
    done++
  }
  if (controller.signal.aborted)
    cancelled = true
  else if (failedCount === BENCHMARK_SHADERS.length)
    failure = getT().settings.background.shader.benchmark.unavailable()
  currentShaderId = null
  activeRun = null
  running = false
}
