import type { PassChannel, ShaderDefinition, ShaderPass, TextureSource } from './types'
import { getThemeColors, parseHexColor } from '$lib/theme-colors'

const MAX_CHANNELS = 4
const NOISE_TEXTURE_SIZE_MATCHING_HARDCODED_SHADER_DIVISORS = 256

const GL_RGBA16F = 0x881A
const GL_RGBA32F = 0x8814
const GL_HALF_FLOAT = 0x140B
const GL_FLOAT = 0x1406

const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  preserveDrawingBuffer: false,
  powerPreference: 'low-power',
}

export interface GlContext {
  gl: WebGLRenderingContext
  webgl2: boolean
}

/**
 * Shader sources default to GLSL ES 1.00, which a WebGL2 context still accepts
 * (a source with no `#version` directive defaults to 100); definitions with
 * `glslVersion` 300 get `#version 300 es` in `prepareSource` and need WebGL2.
 * Ask for WebGL2 first and fall back to WebGL1 where it is unavailable.
 * Nothing below uses WebGL2-only entry points, so both paths share the same code.
 */
export function getContext(element: HTMLCanvasElement): GlContext | null {
  const webgl2 = element.getContext('webgl2', CONTEXT_ATTRIBUTES)
  if (webgl2)
    return { gl: webgl2, webgl2: true }
  const gl = element.getContext('webgl', CONTEXT_ATTRIBUTES)
  return gl
    ? { gl, webgl2: false }
    : null
}

function glDiagnostics(gl: WebGLRenderingContext): string {
  const error = gl.getError()
  const lost = gl.isContextLost()
  return `empty info log (glError=0x${error.toString(16).padStart(4, '0')}, contextLost=${lost})`
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
  label: string,
): WebGLShader {
  const shader = gl.createShader(type)
  if (shader === null || shader === undefined)
    throw new Error(`Unable to create the background ${label} shader.`)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS) === true
  if (!compiled) {
    const info = gl.getShaderInfoLog(shader)?.trim() ?? ''
    gl.deleteShader(shader)
    const detail = info.length > 0
      ? info
      : glDiagnostics(gl)
    throw new Error(`Unable to compile the ${label} shader: ${detail}`)
  }
  return shader
}

function prepareSource(definition: ShaderDefinition, source: string, isVertex: boolean): string {
  if ((definition.glslVersion ?? 100) < 300)
    return source
  if (!isVertex) {
    return `#version 300 es\n${source}`
  }
  const translated = source
    .replace(/\battribute\b/g, 'in')
    .replace(/\bvarying\b/g, 'out')
  return `#version 300 es\n${translated}`
}

function createProgram(
  gl: WebGLRenderingContext,
  definition: ShaderDefinition,
  fragmentSource: string,
  label: string,
): WebGLProgram {
  const vertexShader = compileShader(
    gl,
    gl.VERTEX_SHADER,
    prepareSource(definition, definition.vertexShader, true),
    'vertex',
  )
  let fragmentShader: WebGLShader | null = null
  try {
    fragmentShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      prepareSource(definition, fragmentSource, false),
      label,
    )
    const program = gl.createProgram()
    if (program === null || program === undefined)
      throw new Error('Unable to create the background shader program.')
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    const linked = gl.getProgramParameter(program, gl.LINK_STATUS) === true
    if (!linked) {
      const info = gl.getProgramInfoLog(program)?.trim() ?? ''
      gl.deleteProgram(program)
      const detail = info.length > 0
        ? info
        : glDiagnostics(gl)
      throw new Error(`Unable to link the ${label} shader: ${detail}`)
    }
    return program
  }
  finally {
    gl.deleteShader(vertexShader)
    if (fragmentShader !== null)
      gl.deleteShader(fragmentShader)
  }
}

function createNoiseTexture(gl: WebGLRenderingContext, size: number = NOISE_TEXTURE_SIZE_MATCHING_HARDCODED_SHADER_DIVISORS): WebGLTexture {
  const texels = size * size * 4
  const data = new Uint8Array(texels)
  let seed = 0x9E3779B9
  for (let i = 0; i < texels; i++) {
    seed = (seed + 0x6D2B79F5) | 0
    let t = seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    data[i] = ((t ^ (t >>> 14)) >>> 0) & 0xFF
  }

  const texture = gl.createTexture()
  if (texture === null || texture === undefined)
    throw new Error('Unable to create the background noise texture.')
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.bindTexture(gl.TEXTURE_2D, null)
  return texture
}

function probeFilterableTargetByCreatingOnePixelTarget(gl: WebGLRenderingContext): 'half' | 'float' | null {
  gl.getExtension('EXT_color_buffer_float')
  gl.getExtension('EXT_color_buffer_half_float')
  gl.getExtension('OES_texture_float_linear')
  gl.getExtension('OES_texture_half_float_linear')
  for (const format of ['half', 'float'] as const) {
    try {
      const probe = createTarget(gl, 1, 1, 'clamp', format)
      destroyTarget(gl, probe)
      return format
    }
    catch {
    }
  }
  return null
}

interface RenderTarget {
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
  width: number
  height: number
}

function createTarget(
  gl: WebGLRenderingContext,
  width: number,
  height: number,
  wrap: 'clamp' | 'repeat',
  format: 'half' | 'float',
): RenderTarget {
  const wrapMode = wrap === 'repeat'
    ? gl.REPEAT
    : gl.CLAMP_TO_EDGE
  const texture = gl.createTexture()
  if (texture === null || texture === undefined)
    throw new Error('Unable to create a background buffer texture.')
  gl.bindTexture(gl.TEXTURE_2D, texture)
  if (format === 'half')
    gl.texImage2D(gl.TEXTURE_2D, 0, GL_RGBA16F, width, height, 0, gl.RGBA, GL_HALF_FLOAT, null)
  else
    gl.texImage2D(gl.TEXTURE_2D, 0, GL_RGBA32F, width, height, 0, gl.RGBA, GL_FLOAT, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapMode)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapMode)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.bindTexture(gl.TEXTURE_2D, null)

  const framebuffer = gl.createFramebuffer()
  if (framebuffer === null || framebuffer === undefined)
    throw new Error('Unable to create a background framebuffer.')
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(framebuffer)
    gl.deleteTexture(texture)
    throw new Error(`Incomplete background framebuffer (0x${status.toString(16)}).`)
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.viewport(0, 0, width, height)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  return { texture, framebuffer, width, height }
}

function destroyTarget(gl: WebGLRenderingContext, target: RenderTarget) {
  gl.deleteFramebuffer(target.framebuffer)
  gl.deleteTexture(target.texture)
}

interface BufferTargets {
  targets: [RenderTarget, RenderTarget]
  latest: 0 | 1
  screenSized: boolean
}

interface PassRuntime {
  definition: ShaderPass
  program: WebGLProgram
  positionLocation: number
  uniform: {
    resolution: WebGLUniformLocation | null
    time: WebGLUniformLocation | null
    mouse: WebGLUniformLocation | null
    frame: WebGLUniformLocation | null
    timeOfDay: WebGLUniformLocation | null
    channelResolution: WebGLUniformLocation | null
    themeBase: WebGLUniformLocation | null
    themeAccents: WebGLUniformLocation | null
    samplers: Array<WebGLUniformLocation | null>
  }
  buffer: BufferTargets | null
  dirty: boolean
}

function resolvePasses(definition: ShaderDefinition): ShaderPass[] {
  if (definition.passes && definition.passes.length > 0)
    return [...definition.passes]
  return [
    {
      id: 'image',
      fragmentShader: definition.fragmentShader,
      channels: (definition.channels ?? []).map<PassChannel>(texture => ({ texture })),
    },
  ]
}

function localTimeOfDay(): number {
  const now = new Date()
  const seconds = now.getHours()
    * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000
  return seconds / 86400
}

export interface PipelineOptions {
  gl: WebGLRenderingContext
  webgl2: boolean
  canvas: HTMLCanvasElement
  definition: ShaderDefinition
  renderSize: (renderScale: number) => { width: number, height: number }
  initialScale: number
  paused: boolean
  redrawOnImage: boolean
  mouseState: { enabled: boolean }
}

interface ShaderPipelinePointer {
  update: (event: PointerEvent) => void
  move: (event: PointerEvent) => void
  down: (event: PointerEvent) => void
  up: () => void
}

export interface ShaderPipeline {
  renderFrame: (time: number) => void
  resize: () => void
  setScale: (scale: number) => void
  currentScale: () => number
  imagesSettled: () => boolean
  readonly hasMouse: boolean
  readonly pointer: ShaderPipelinePointer
  dispose: () => void
}

/**
 * Build the GL state for `definition`. Returns the pipeline handle; if anything
 * throws mid-setup, whatever was created so far is released before the error
 * escapes.
 */
export function createPipeline(options: PipelineOptions): ShaderPipeline {
  const {
    gl,
    webgl2,
    canvas: element,
    definition,
    renderSize,
    initialScale,
    paused,
    redrawOnImage,
    mouseState,
  } = options

  const disposers: Array<() => void> = []
  const dispose = () => {
    while (disposers.length > 0)
      disposers.pop()?.()
  }

  try {
    if ((definition.glslVersion ?? 100) >= 300 && !webgl2) {
      throw new Error([
        `The "${definition.id}" shader is written in GLSL ES 3.00, which needs a `,
        'WebGL2 context; this browser fell back to WebGL1.',
      ].join(''))
    }

    const passDefinitions = resolvePasses(definition)
    const multiPass = passDefinitions.length > 1
    const format = multiPass
      ? probeFilterableTargetByCreatingOnePixelTarget(gl)
      : null
    if (multiPass && !format) {
      throw new Error([
        'Multipass shaders need a filterable float colour attachment; this context ',
        'offers neither RGBA16F nor RGBA32F (WebGL2 with EXT_color_buffer_float).',
      ].join(''))
    }

    const quadBuffer = gl.createBuffer()
    if (quadBuffer === null || quadBuffer === undefined)
      throw new Error('Unable to create the background shader buffer.')
    disposers.push(() => gl.deleteBuffer(quadBuffer))
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const passes: PassRuntime[] = []
    const buffers = new Map<string, BufferTargets>()
    const disposeBuffers = () => {
      for (const buffer of buffers.values()) {
        destroyTarget(gl, buffer.targets[0])
        destroyTarget(gl, buffer.targets[1])
      }
      buffers.clear()
    }
    disposers.push(disposeBuffers)

    let runtimeScale = initialScale
    const currentRenderSize = () => renderSize(runtimeScale)

    const allocateBuffer = (
      id: string,
      pass: ShaderPass,
      size: { width: number, height: number },
      screenSized: boolean,
    ) => {
      const wrap = pass.wrap ?? 'clamp'
      const targets: [RenderTarget, RenderTarget] = [
        createTarget(gl, size.width, size.height, wrap, format ?? 'half'),
        createTarget(gl, size.width, size.height, wrap, format ?? 'half'),
      ]
      const buffersHeldByPasses = buffers.get(id)
      if (buffersHeldByPasses) {
        destroyTarget(gl, buffersHeldByPasses.targets[0])
        destroyTarget(gl, buffersHeldByPasses.targets[1])
        buffersHeldByPasses.targets = targets
        buffersHeldByPasses.latest = 0
        buffersHeldByPasses.screenSized = screenSized
        return
      }
      buffers.set(id, { targets, latest: 0, screenSized })
    }

    const canvasSize = currentRenderSize()
    element.width = canvasSize.width
    element.height = canvasSize.height

    passDefinitions.forEach((passDefinition, index) => {
      const label = multiPass
        ? `"${passDefinition.id}" pass`
        : 'fragment'
      const program = createProgram(gl, definition, passDefinition.fragmentShader, label)
      disposers.push(() => gl.deleteProgram(program))

      const positionLocation = gl.getAttribLocation(program, 'aPosition')
      if (positionLocation === -1)
        throw new Error(`The ${label} has no position attribute.`)

      const samplers: Array<WebGLUniformLocation | null> = []
      for (let i = 0; i < MAX_CHANNELS; i++)
        samplers.push(gl.getUniformLocation(program, `iChannel${i}`))

      const isFinal = index === passDefinitions.length - 1
      let buffer: BufferTargets | null = null
      if (!isFinal) {
        allocateBuffer(
          passDefinition.id,
          passDefinition,
          passDefinition.size ?? canvasSize,
          !passDefinition.size,
        )
        buffer = buffers.get(passDefinition.id) ?? null
      }

      passes.push({
        definition: passDefinition,
        program,
        positionLocation,
        uniform: {
          resolution: gl.getUniformLocation(program, 'iResolution'),
          time: gl.getUniformLocation(program, 'iTime'),
          mouse: gl.getUniformLocation(program, 'iMouse'),
          frame: gl.getUniformLocation(program, 'iFrame'),
          timeOfDay: gl.getUniformLocation(program, 'iTimeOfDay'),
          channelResolution: gl.getUniformLocation(program, 'iChannelResolution[0]'),
          themeBase: definition.themeColors
            ? gl.getUniformLocation(program, 'uBase00')
            : null,
          themeAccents: definition.themeColors
            ? gl.getUniformLocation(program, 'uAccent[0]')
            : null,
          samplers,
        },
        buffer,
        dirty: true,
      })
    })

    const noiseTextures = new Map<number, WebGLTexture>()
    const imageEntries = new Map<string, ImageEntry>()
    const getNoiseTexture = (size: number = NOISE_TEXTURE_SIZE_MATCHING_HARDCODED_SHADER_DIVISORS) => {
      let texture = noiseTextures.get(size)
      if (!texture) {
        texture = createNoiseTexture(gl, size)
        noiseTextures.set(size, texture)
      }
      return texture
    }

    let disposed = false
    disposers.push(() => {
      disposed = true
      for (const texture of noiseTextures.values())
        gl.deleteTexture(texture)
      noiseTextures.clear()
      for (const entry of imageEntries.values()) {
        if (entry.texture)
          gl.deleteTexture(entry.texture)
      }
      imageEntries.clear()
    })

    interface ResolvedChannel {
      texture: WebGLTexture | null
      width: number
      height: number
    }

    interface ImageEntry {
      texture: WebGLTexture | null
      width: number
      height: number
      failed: boolean
    }

    let renderedTime = 0

    const loadImage = (url: string, wrap: 'clamp' | 'repeat', flipY: boolean): ImageEntry => {
      const key = `${url}|${wrap}|${flipY ? 'flip' : 'noflip'}`
      const cached = imageEntries.get(key)
      if (cached !== undefined)
        return cached

      const entry: ImageEntry = {
        texture: null,
        width: 0,
        height: 0,
        failed: false,
      }
      imageEntries.set(key, entry)
      const image = new Image()
      image.onload = () => {
        if (disposed)
          return
        try {
          const texture = gl.createTexture()
          if (texture === null || texture === undefined)
            throw new Error('Unable to create the texture.')
          gl.bindTexture(gl.TEXTURE_2D, texture)
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
          const wrapMode = wrap === 'repeat'
            ? gl.REPEAT
            : gl.CLAMP_TO_EDGE
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapMode)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapMode)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          gl.bindTexture(gl.TEXTURE_2D, null)
          entry.texture = texture
          entry.width = image.width
          entry.height = image.height
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
          for (const pass of passes) {
            if (pass.definition.once)
              pass.dirty = true
          }
          if (redrawOnImage)
            renderFrame(renderedTime)
        }
        catch (error) {
          entry.failed = true
          console.error('[shader-background] Unable to upload a shader texture.', error)
        }
      }
      image.onerror = () => {
        entry.failed = true
        console.error(
          `[shader-background] Unable to load the shader texture "${url}"; using the generated noise.`,
        )
      }
      image.src = url
      return entry
    }

    const resolveTextureSource = (source: TextureSource): ResolvedChannel => {
      if (source === 'noise') {
        return {
          texture: getNoiseTexture(),
          width: NOISE_TEXTURE_SIZE_MATCHING_HARDCODED_SHADER_DIVISORS,
          height: NOISE_TEXTURE_SIZE_MATCHING_HARDCODED_SHADER_DIVISORS,
        }
      }
      if ('noise' in source) {
        const size = source.noise
        return {
          texture: getNoiseTexture(size),
          width: size,
          height: size,
        }
      }
      const entry = loadImage(source.image, source.wrap ?? 'clamp', source.flipY ?? false)
      if (entry.texture)
        return { texture: entry.texture, width: entry.width, height: entry.height }
      const fallback = source.noiseFallback ?? NOISE_TEXTURE_SIZE_MATCHING_HARDCODED_SHADER_DIVISORS
      return {
        texture: getNoiseTexture(fallback),
        width: fallback,
        height: fallback,
      }
    }

    const resolveChannel = (channel: PassChannel | null | undefined): ResolvedChannel => {
      if (!channel)
        return { texture: null, width: 0, height: 0 }
      if ('texture' in channel)
        return resolveTextureSource(channel.texture)
      const buffer = buffers.get(channel.buffer)
      if (!buffer)
        return { texture: null, width: 0, height: 0 }
      const target = buffer.targets[buffer.latest]
      return { texture: target.texture, width: target.width, height: target.height }
    }

    let frameCount = 0
    let pointerX = 0
    let pointerY = 0
    let pressX = 0
    let pressY = 0
    let pointerDown = false

    let timeOfDay = localTimeOfDay()
    const channelResolution = new Float32Array(MAX_CHANNELS * 3)
    const themeBaseColor = new Float32Array(3)
    const themeAccentColors = new Float32Array(24)
    let themeColorsDirty = definition.themeColors === true
    const refreshThemeColors = () => {
      const colors = getThemeColors()
      themeBaseColor.set(parseHexColor(colors.base) ?? [0, 0, 0])
      colors.accents.forEach((hex, index) => {
        themeAccentColors.set(parseHexColor(hex) ?? [0, 0, 0], index * 3)
      })
      themeColorsDirty = false
    }
    const warnedChannels = new Set<string>()

    const drawPass = (pass: PassRuntime, time: number) => {
      const target = pass.buffer
        ? pass.buffer.targets[pass.buffer.latest === 0
          ? 1
          : 0]
        : null
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.framebuffer : null)
      const width = target ? target.width : element.width
      const height = target ? target.height : element.height
      gl.viewport(0, 0, width, height)

      gl.useProgram(pass.program)
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
      gl.enableVertexAttribArray(pass.positionLocation)
      gl.vertexAttribPointer(pass.positionLocation, 2, gl.FLOAT, false, 0, 0)

      channelResolution.fill(0)
      for (let i = 0; i < MAX_CHANNELS; i++) {
        const resolved = resolveChannel(pass.definition.channels?.[i] ?? null)
        if (!resolved.texture && pass.uniform.samplers[i]) {
          const key = `${definition.id}/${pass.definition.id}/${i}`
          if (!warnedChannels.has(key)) {
            warnedChannels.add(key)
            console.warn([
              `[shader-background] The "${definition.id}" shader samples iChannel${i}, `,
              'but no texture is bound to it. ',
              'The GPU reads an incomplete texture, which samples as black; ',
              'declare a channel source in the shader definition.',
            ].join(''))
          }
        }
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, resolved.texture)
        const sampler = pass.uniform.samplers[i]
        if (sampler)
          gl.uniform1i(sampler, i)
        if (resolved.texture) {
          channelResolution[i * 3] = resolved.width
          channelResolution[i * 3 + 1] = resolved.height
          channelResolution[i * 3 + 2] = 1
        }
      }
      if (pass.uniform.channelResolution)
        gl.uniform3fv(pass.uniform.channelResolution, channelResolution)
      if (definition.themeColors) {
        if (themeColorsDirty)
          refreshThemeColors()
        if (pass.uniform.themeBase)
          gl.uniform3fv(pass.uniform.themeBase, themeBaseColor)
        if (pass.uniform.themeAccents)
          gl.uniform3fv(pass.uniform.themeAccents, themeAccentColors)
      }

      if (pass.uniform.resolution)
        gl.uniform3f(pass.uniform.resolution, width, height, 1)
      if (pass.uniform.time)
        gl.uniform1f(pass.uniform.time, time)
      if (pass.uniform.frame)
        gl.uniform1i(pass.uniform.frame, frameCount)
      if (pass.uniform.timeOfDay)
        gl.uniform1f(pass.uniform.timeOfDay, timeOfDay)
      if (pass.uniform.mouse) {
        const live = mouseState.enabled
        gl.uniform4f(
          pass.uniform.mouse,
          live ? pointerX : 0,
          live ? pointerY : 0,
          live && pointerDown
            ? pressX
            : 0,
          live && pointerDown
            ? pressY
            : 0,
        )
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      if (pass.buffer) {
        pass.buffer.latest = pass.buffer.latest === 0
          ? 1
          : 0
        pass.dirty = false
      }
    }

    function renderFrame(time: number) {
      renderedTime = time
      timeOfDay = localTimeOfDay()
      frameCount++
      for (const pass of passes) {
        if (pass.definition.once && !pass.dirty)
          continue
        drawPass(pass, time)
      }
    }

    const relayout = (next: { width: number, height: number }) => {
      if (next.width === element.width && next.height === element.height)
        return
      element.width = next.width
      element.height = next.height
      for (const [id, buffer] of buffers) {
        if (!buffer.screenSized)
          continue
        const passDefinition = passDefinitions.find(candidate => candidate.id === id)
        if (passDefinition)
          allocateBuffer(id, passDefinition, next, true)
      }
      for (const pass of passes) {
        if (!pass.buffer || pass.buffer.screenSized)
          pass.dirty = true
      }
      renderFrame(paused ? 0 : renderedTime)
    }

    const resize = () => relayout(currentRenderSize())

    const setScale = (scale: number) => {
      if (scale === runtimeScale)
        return
      runtimeScale = scale
      relayout(currentRenderSize())
    }

    const imagesSettled = () => {
      for (const entry of imageEntries.values()) {
        if (!entry.texture && !entry.failed)
          return false
      }
      return true
    }

    const updatePointer = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0)
        return
      pointerX = ((event.clientX - rect.left) / rect.width) * element.width
      pointerY = ((rect.bottom - event.clientY) / rect.height) * element.height
    }
    const pointer: ShaderPipelinePointer = {
      update: updatePointer,
      move: (event: PointerEvent) => {
        updatePointer(event)
        const down = event.buttons > 0
        if (down && !pointerDown) {
          pressX = pointerX
          pressY = pointerY
        }
        pointerDown = down
      },
      down: (event: PointerEvent) => {
        updatePointer(event)
        pressX = pointerX
        pressY = pointerY
        pointerDown = true
      },
      up: () => {
        pointerDown = false
      },
    }

    const hasMouse = passes.some(pass => pass.uniform.mouse !== null)

    if (definition.themeColors && typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        themeColorsDirty = true
        if (!disposed)
          renderFrame(renderedTime)
      })
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'class', 'style'],
      })
      disposers.push(() => observer.disconnect())
    }

    return {
      renderFrame,
      resize,
      setScale,
      currentScale: () => runtimeScale,
      imagesSettled,
      hasMouse,
      pointer,
      dispose,
    }
  }
  catch (error) {
    dispose()
    throw error
  }
}
