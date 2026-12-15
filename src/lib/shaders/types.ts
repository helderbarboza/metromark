export type TextureSource
  = | 'noise'
    | {
      readonly noise: number
    }
    | {
      readonly image: string
      readonly wrap?: 'clamp' | 'repeat'
      readonly flipY?: boolean
      readonly noiseFallback?: number
    }

export type PassChannel
  = | { readonly texture: TextureSource }
    | { readonly buffer: string }

export interface ShaderPass {
  id: string
  fragmentShader: string
  channels?: readonly (PassChannel | null)[]
  size?: { readonly width: number, readonly height: number }
  once?: boolean
  wrap?: 'clamp' | 'repeat'
}

export interface ShaderDefinition {
  id: string
  name: string
  vertexShader: string
  fragmentShader: string
  channels?: readonly TextureSource[]
  glslVersion?: 100 | 300
  passes?: readonly ShaderPass[]
  renderScale?: number
  themeColors?: boolean
}
