/**
 * Swiss Alps - https://www.shadertoy.com/view/ttcSD8
 * by piyushslayer - CC BY-NC-SA 3.0 (Attribution-NonCommercial-ShareAlike 3.0
 *   Unported; https://creativecommons.org/licenses/by-nc-sa/3.0/).
 *
 * Non-commercial use only. Redistribution and derivatives must keep this
 * attribution and the same CC BY-NC-SA 3.0 license. MetroMark is distributed
 * free of charge and does not use this work commercially.
 *
 * Embedded third-party material whose licenses are unverified; treat them as
 * CC BY-NC-SA 3.0 as well:
 *   - robobo1221's fake atmospheric scattering (https://www.shadertoy.com/view/4tVSRt),
 *     slightly modified, in common.ts.
 *   - the lens flare routine (https://www.shadertoy.com/view/XdfXRX), in image.ts.
 *
 * Five buffer passes and an image pass: A generates the tileable Perlin-Worley
 * noise, B ray marches the terrain, C ray marches the clouds, D runs TXAA over the
 * clouds, and the image pass blurs, composites, scatters, flares and tonemaps. The
 * pass bodies are copied verbatim from the export; the only behavioural change is
 * `getSun` in Common, which takes the sun's position from the viewer's wall clock
 * (`iTimeOfDay`) instead of running its own cycle, so the day/night the shader was
 * built around is now the real one. Holding the pointer down still drags the sun,
 * exactly as upstream.
 *
 * Why this needs WebGL2 and ES 3.00:
 *   - `uint` hashes with XOR/multiply (`hash13`, `hash33`), `ivec2 & 255` masks and
 *     `texelFetch` are all ES 3.00-only. The export is compiled as-is, not rewritten.
 *   - Buffers are float render targets. Buffer B packs the marched terrain distance
 *     into alpha (`CAMERA_FAR` means "sky") and Buffer C carries the cloud
 *     transmittance there, neither of which survives 8-bit targets.
 *
 * Buffer A is the odd one: it regenerates only when `int(BufferB.texel(0,0).r)` stops
 * matching `iResolution.x`, which is how upstream detects a resize. That works here
 * unchanged because each pass's channels are rebound after every resize and a fresh
 * target reads as zero.
 *
 * Cost: 18 cloud steps with a 6-step light march each, on top of a 200-step terrain
 * march with 12-octave normals and an 80-step shadow march - but only for one pixel
 * in sixteen per pass per frame (`writeToPixel`), with the rest carried forward. So
 * the pipeline takes 16 frames to fill in after a resize, and a moving sun needs
 * those frames to settle. It defaults to a reduced render scale.
 */
import type { ShaderDefinition } from '$lib/shaders/types'
import { VERTEX_SHADER } from '$lib/shaders/vertex'
import { EPILOGUE, PRELUDE } from './adapter'
import { BUFFER_A } from './buffer-a'
import { BUFFER_B } from './buffer-b'
import { BUFFER_C } from './buffer-c'
import { BUFFER_D } from './buffer-d'
import { COMMON } from './common'
import { IMAGE } from './image'

const pass = (body: string) => `${PRELUDE}\n${COMMON}\n${body}\n${EPILOGUE}`

const VALUE_NOISE_URL = new URL('./value-noise.png', import.meta.url).href
const BLUE_NOISE_URL = new URL('./blue-noise.png', import.meta.url).href

export const swissAlps: ShaderDefinition = {
  id: 'swiss-alps',
  name: 'Swiss Alps',
  vertexShader: VERTEX_SHADER,
  fragmentShader: pass(IMAGE),
  glslVersion: 300,
  renderScale: 0.5,
  passes: [
    {
      id: 'a',
      fragmentShader: pass(BUFFER_A),
      channels: [
        { buffer: 'a' },
        { buffer: 'b' },
      ],
      wrap: 'repeat',
    },
    {
      id: 'b',
      fragmentShader: pass(BUFFER_B),
      channels: [
        {
          texture: {
            image: VALUE_NOISE_URL,
            wrap: 'repeat',
            flipY: true,
            noiseFallback: 256,
          },
        },
        {
          buffer: 'b',
        },
      ],
      wrap: 'clamp',
    },
    {
      id: 'c',
      fragmentShader: pass(BUFFER_C),
      channels: [
        { buffer: 'b' },
        { buffer: 'c' },
        { buffer: 'a' },
        {
          texture: {
            image: BLUE_NOISE_URL,
            wrap: 'repeat',
            flipY: false,
            noiseFallback: 1024,
          },
        },
      ],
      wrap: 'clamp',
    },
    {
      id: 'd',
      fragmentShader: pass(BUFFER_D),
      channels: [
        { buffer: 'c' },
        { buffer: 'd' },
      ],
      wrap: 'clamp',
    },
    {
      id: 'image',
      fragmentShader: pass(IMAGE),
      channels: [
        { buffer: 'b' },
        { buffer: 'd' },
      ],
    },
  ],
}
