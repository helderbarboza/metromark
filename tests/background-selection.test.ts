import type { BackgroundControl } from '$lib/background-selection'
import {
  isControlVisible,
  mergeBackgroundSelection,
  patchBackground,
  rememberBackground,
} from '$lib/background-selection'
import { BACKGROUND_DEFAULTS } from '$lib/config'
import { describe, expect, it } from 'vitest'

const CONTROLS: BackgroundControl[] = [
  'placement',
  'fit',
  'backdrop',
  'opacity',
  'parallax',
  'zoom',
  'pause',
  'speed',
]

function visible(type: 'color' | 'image' | 'shader' | 'youtube') {
  return CONTROLS.filter(control => isControlVisible(type, control))
}

describe('isControlVisible', () => {
  it('shows placement for every background type', () => {
    for (const type of ['color', 'image', 'shader', 'youtube'] as const)
      expect(isControlVisible(type, 'placement')).toBe(true)
  })

  it('shows Fit only for Image and YouTube', () => {
    expect(visible('color')).not.toContain('fit')
    expect(visible('image')).toContain('fit')
    expect(visible('shader')).not.toContain('fit')
    expect(visible('youtube')).toContain('fit')
  })

  it('shows shared display controls for every media type', () => {
    for (const type of ['image', 'shader', 'youtube'] as const) {
      for (const control of [
        'backdrop',
        'opacity',
        'parallax',
        'zoom',
      ] as const)
        expect(isControlVisible(type, control)).toBe(true)
    }
  })

  it('shows Pause and Speed only for animated types', () => {
    expect(visible('color')).not.toContain('pause')
    expect(visible('image')).not.toContain('speed')
    expect(visible('shader')).toContain('pause')
    expect(visible('shader')).toContain('speed')
    expect(visible('youtube')).toContain('pause')
    expect(visible('youtube')).toContain('speed')
  })
})

describe('mergeBackgroundSelection', () => {
  it('carries shared values into the next type', () => {
    const previous = {
      ...BACKGROUND_DEFAULTS.image,
      opacity: 0.4,
      parallax: true,
      parallaxZoom: 2.5,
      auto: false,
      color: '#123456',
    }
    const next = mergeBackgroundSelection(previous, 'youtube')
    expect(next).toMatchObject({
      type: 'youtube',
      opacity: 0.4,
      parallax: true,
      parallaxZoom: 2.5,
      auto: false,
      color: '#123456',
    })
  })

  it('never carries Fit to Shader', () => {
    const next = mergeBackgroundSelection({ ...BACKGROUND_DEFAULTS.image, fit: 'contain' }, 'shader')
    expect(next.type).toBe('shader')
    expect(next).not.toHaveProperty('fit')
  })

  it('restores remembered type-specific values', () => {
    const shader = { ...BACKGROUND_DEFAULTS.shader, shaderId: 'flow', speed: 2 }
    const cache = rememberBackground(shader, {})
    const next = mergeBackgroundSelection(BACKGROUND_DEFAULTS.color, 'shader', cache)
    expect(next).toMatchObject({ shaderId: 'flow', speed: 2 })
  })

  it('does not mutate the caller cache', () => {
    const cache = {}
    rememberBackground(BACKGROUND_DEFAULTS.image, cache)
    expect(cache).toEqual({})
  })
})

describe('patchBackground', () => {
  it('keeps values that are not in the patch', () => {
    const patched = patchBackground(BACKGROUND_DEFAULTS.youtube, { opacity: 0.3 })
    expect(patched).toMatchObject({ type: 'youtube', opacity: 0.3, url: '' })
  })
})
