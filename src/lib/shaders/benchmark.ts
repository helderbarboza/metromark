import type { ShaderDefinition } from './types'
import { createPipeline, getContext } from './pipeline'

const BENCHMARK_SIZE = { width: 480, height: 270 } as const
const WARMUP_FRAMES = 20
const MEASURE_FRAMES = 50

const IMAGES_TIMEOUT_MS = 3000

export const EXCELLENT_MAX_MS = 2
export const GOOD_MAX_MS = 4
export const MODERATE_MAX_MS = 6
export const WEAK_MAX_MS = 8.3

export const BENCHMARK_LEVELS = [
  'excellent',
  'good',
  'moderate',
  'weak',
  'poor',
] as const
export type BenchmarkLevel = (typeof BENCHMARK_LEVELS)[number]

export function classifyFrameTime(avgFrameMs: number): BenchmarkLevel {
  if (avgFrameMs <= EXCELLENT_MAX_MS)
    return 'excellent'
  if (avgFrameMs <= GOOD_MAX_MS)
    return 'good'
  if (avgFrameMs <= MODERATE_MAX_MS)
    return 'moderate'
  if (avgFrameMs <= WEAK_MAX_MS)
    return 'weak'
  return 'poor'
}

export interface ShaderBenchmarkResult {
  shaderId: string
  status: 'ok' | 'failed'
  avgFrameMs: number
  worstFrameMs: number
  level: BenchmarkLevel | null
}

function failedResult(shaderId: string): ShaderBenchmarkResult {
  return {
    shaderId,
    status: 'failed',
    avgFrameMs: 0,
    worstFrameMs: 0,
    level: null,
  }
}

async function nextFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => resolve()))
}

function stallPipelineWithOnePixelReadPixels(gl: WebGLRenderingContext, pixel: Uint8Array): void {
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
}

export interface BenchmarkShaderOptions {
  signalCheckedBetweenFramesOnly?: AbortSignal
}

export async function benchmarkShader(
  definition: ShaderDefinition,
  options: BenchmarkShaderOptions = {},
): Promise<ShaderBenchmarkResult | null> {
  const canvas = document.createElement('canvas')
  const context = getContext(canvas)
  if (!context)
    return failedResult(definition.id)
  const { gl, webgl2 } = context

  const { signalCheckedBetweenFramesOnly } = options
  let dispose: (() => void) | null = null
  try {
    const pipeline = createPipeline({
      gl,
      webgl2,
      canvas,
      definition,
      renderSize: () => ({ ...BENCHMARK_SIZE }),
      initialScale: 1,
      paused: false,
      redrawOnImage: false,
      mouseState: { enabled: false },
    })
    dispose = pipeline.dispose

    for (let i = 0; i < WARMUP_FRAMES; i++) {
      if (signalCheckedBetweenFramesOnly?.aborted === true)
        return null
      pipeline.renderFrame(i / 60)
      await nextFrame()
    }
    const deadline = performance.now() + IMAGES_TIMEOUT_MS
    while (!pipeline.imagesSettled() && performance.now() < deadline) {
      if (signalCheckedBetweenFramesOnly?.aborted === true)
        return null
      await nextFrame()
    }

    const times: number[] = []
    const pixel = new Uint8Array(4)
    for (let i = 0; i < MEASURE_FRAMES; i++) {
      if (signalCheckedBetweenFramesOnly?.aborted === true)
        return null
      await nextFrame()
      const start = performance.now()
      pipeline.renderFrame((WARMUP_FRAMES + i) / 60)
      stallPipelineWithOnePixelReadPixels(gl, pixel)
      times.push(performance.now() - start)
    }

    const avg = times.reduce((sum, value) => sum + value, 0) / times.length
    const worst = Math.max(...times)
    return {
      shaderId: definition.id,
      status: 'ok',
      avgFrameMs: avg,
      worstFrameMs: worst,
      level: classifyFrameTime(avg),
    }
  }
  catch (error) {
    console.error(`[benchmark] Unable to benchmark the "${definition.id}" shader.`, error)
    return failedResult(definition.id)
  }
  finally {
    dispose?.()
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
