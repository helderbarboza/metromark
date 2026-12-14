/**
 * Shared, reactive snapshot of the animated background's performance.
 */

import type { QualityPreference } from '$lib/shaders/quality'

export interface ShaderMetrics {
  shader: string
  fps: number
  frameMs: number
  worstMs: number
  nominalMs: number
  scale: number
  quality: QualityPreference
  level: 'full' | 'reduced' | 'frozen'
  targetFps: number
}

let current = $state<ShaderMetrics | null>(null)

export const shaderMetrics = {
  get current(): ShaderMetrics | null {
    return current
  },
}

export function publishMetrics(value: ShaderMetrics | null): void {
  current = value
}
