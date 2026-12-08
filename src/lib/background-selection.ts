// Pure helpers for the Background settings tab. Keep this module DOM-free so
// the unit project can test selection carry-over and control visibility.

import type {
  ImageBackgroundSettings,
  Settings,
  ShaderBackgroundSettings,
  YoutubeBackgroundSettings,
} from '$lib/config'
import { BACKGROUND_DEFAULTS } from '$lib/config'

export type BackgroundType = Settings['background']['type']
export const BACKGROUND_TYPES = ['color', 'image', 'shader', 'youtube'] as const satisfies readonly BackgroundType[]
export type BackgroundSelection = Settings['background']
export type MediaBackground = ImageBackgroundSettings | ShaderBackgroundSettings | YoutubeBackgroundSettings
export type AnimatedBackground = ShaderBackgroundSettings | YoutubeBackgroundSettings
export type BackgroundCache = Partial<Record<BackgroundType, BackgroundSelection>>

/** Fields shared by every media type. The Color type uses the same color fields. */
export const SHARED_BACKGROUND_KEYS = [
  'fit',
  'opacity',
  'parallax',
  'parallaxZoom',
  'auto',
  'color',
] as const

/** All optional fields of the media variants, without their discriminating `type`. */
export type BackgroundPatch = Partial<Omit<ImageBackgroundSettings, 'type'>>
  & Partial<Omit<ShaderBackgroundSettings, 'type'>>
  & Partial<Omit<YoutubeBackgroundSettings, 'type'>>

export type BackgroundControl
  = | 'placement'
    | 'fit'
    | 'backdrop'
    | 'opacity'
    | 'parallax'
    | 'zoom'
    | 'pause'
    | 'speed'

const MEDIA_TYPES: readonly BackgroundType[] = ['image', 'shader', 'youtube']
const ANIMATED_TYPES: readonly BackgroundType[] = ['shader', 'youtube']

/** Narrow a value from a picklist to a background type. */
export function isBackgroundType(value: string): value is BackgroundType {
  const all: readonly string[] = BACKGROUND_TYPES
  return all.includes(value)
}

/** True when a control applies to the selected background type. */
export function isControlVisible(type: BackgroundType, control: BackgroundControl): boolean {
  if (control === 'placement')
    return true
  if (!MEDIA_TYPES.includes(type))
    return false
  if (control === 'fit')
    return type === 'image' || type === 'youtube'
  if (control === 'pause' || control === 'speed')
    return ANIMATED_TYPES.includes(type)
  return true
}

/** Store a copy of `current` under its type without mutating the caller's cache. */
export function rememberBackground(
  current: BackgroundSelection,
  cache: BackgroundCache,
): BackgroundCache {
  return { ...cache, [current.type]: current }
}

interface SharedValues {
  fit?: ImageBackgroundSettings['fit']
  opacity?: number
  parallax?: boolean
  parallaxZoom?: number
  auto?: boolean
  color?: string
}

function sharedValues(background: BackgroundSelection): SharedValues {
  const values: SharedValues = {}
  if ('fit' in background && background.fit !== undefined)
    values.fit = background.fit
  if ('opacity' in background && background.opacity !== undefined)
    values.opacity = background.opacity
  if ('parallax' in background && background.parallax !== undefined)
    values.parallax = background.parallax
  if ('parallaxZoom' in background && background.parallaxZoom !== undefined)
    values.parallaxZoom = background.parallaxZoom
  if (background.auto !== undefined)
    values.auto = background.auto
  if (background.color !== undefined)
    values.color = background.color
  return values
}

/**
 * Build the next variant. Shared display values carry over from `previous`;
 * type-specific values are restored from the cache when available.
 */
export function mergeBackgroundSelection(
  previous: BackgroundSelection,
  nextType: BackgroundType,
  cache: BackgroundCache = {},
): BackgroundSelection {
  const shared = sharedValues(previous)
  const remembered = cache[nextType]
  const defaults = BACKGROUND_DEFAULTS

  if (nextType === 'color') {
    return {
      type: 'color',
      auto: shared.auto ?? defaults.color.auto,
      color: shared.color ?? defaults.color.color,
    }
  }
  if (nextType === 'image') {
    const saved = remembered?.type === 'image'
      ? remembered
      : undefined
    return {
      type: 'image',
      url: saved?.url ?? defaults.image.url,
      fit: shared.fit ?? defaults.image.fit,
      opacity: shared.opacity ?? defaults.image.opacity,
      parallax: shared.parallax ?? defaults.image.parallax,
      parallaxZoom: shared.parallaxZoom ?? defaults.image.parallaxZoom,
      auto: shared.auto ?? defaults.image.auto,
      color: shared.color ?? defaults.image.color,
    }
  }
  if (nextType === 'shader') {
    const saved = remembered?.type === 'shader'
      ? remembered
      : undefined
    return {
      type: 'shader',
      shaderId: saved?.shaderId ?? defaults.shader.shaderId,
      speed: saved?.speed ?? defaults.shader.speed,
      targetFps: saved?.targetFps ?? defaults.shader.targetFps,
      mouseInteraction: saved?.mouseInteraction ?? defaults.shader.mouseInteraction,
      paused: saved?.paused ?? false,
      renderScale: saved?.renderScale ?? defaults.shader.renderScale,
      quality: saved?.quality ?? defaults.shader.quality,
      opacity: shared.opacity ?? defaults.shader.opacity,
      parallax: shared.parallax ?? defaults.shader.parallax,
      parallaxZoom: shared.parallaxZoom ?? defaults.shader.parallaxZoom,
      auto: shared.auto ?? defaults.shader.auto,
      color: shared.color ?? defaults.shader.color,
    }
  }
  const saved = remembered?.type === 'youtube'
    ? remembered
    : undefined
  return {
    type: 'youtube',
    url: saved?.url ?? defaults.youtube.url,
    playbackRate: saved?.playbackRate ?? defaults.youtube.playbackRate,
    playlistOrder: saved?.playlistOrder ?? defaults.youtube.playlistOrder,
    paused: saved?.paused ?? defaults.youtube.paused,
    fit: shared.fit ?? defaults.youtube.fit,
    opacity: shared.opacity ?? defaults.youtube.opacity,
    parallax: shared.parallax ?? defaults.youtube.parallax,
    parallaxZoom: shared.parallaxZoom ?? defaults.youtube.parallaxZoom,
    auto: shared.auto ?? defaults.youtube.auto,
    color: shared.color ?? defaults.youtube.color,
  }
}

/** Apply an optional-field patch to a variant without changing its type. */
export function patchBackground(
  background: BackgroundSelection,
  patch: BackgroundPatch,
): BackgroundSelection {
  return {
    ...background,
    ...patch,
  }
}
