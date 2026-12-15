import type { ShaderDefinition } from '$lib/shaders/types'
import { VERTEX_SHADER } from '$lib/shaders/vertex'
import { FRAGMENT_SHADER } from './fragment'

export const aurora: ShaderDefinition = {
  id: 'aurora',
  name: 'Aurora',
  vertexShader: VERTEX_SHADER,
  fragmentShader: FRAGMENT_SHADER,
  themeColors: true,
  renderScale: 0.75,
}
