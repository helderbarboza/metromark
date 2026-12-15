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

export const NONE_SHADER_ID = 'none'

export function getShader(id: string): ShaderDefinition | undefined {
  return byId.get(id)
}
