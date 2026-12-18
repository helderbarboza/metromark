import type { ShaderDefinition } from './types'
import { aurora } from './aurora'
import { clouds } from './clouds'
import { flow } from './flow'
import { incense } from './incense'
import { monterey } from './monterey'
import { prismFlow } from './prism-flow'
import { swissAlps } from './swiss_alps'

export type { ShaderDefinition } from './types'
export const shaders = {
  aurora,
  clouds,
  flow,
  incense,
  monterey,
  'prism-flow': prismFlow,
  'swiss-alps': swissAlps,
} as const satisfies Record<string, ShaderDefinition>

export const shaderList: readonly ShaderDefinition[] = Object.values(shaders)
const byId = new Map(shaderList.map(definition => [definition.id, definition]))

/**
 * Selection id for "no shader background" (base color only). Stored and
 * persisted like a shader id, but it has no definition and renders nothing.
 * It is the default selection so the new-tab page and the shader benchmark
 * are not competing with a shader that was never asked for.
 */
export const NONE_SHADER_ID = 'none'

export function getShader(id: string): ShaderDefinition | undefined {
  return byId.get(id)
}
