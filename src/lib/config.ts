import type { Locales } from '$i18n/i18n-types'
import * as v from 'valibot'

/** Allowed values behind the settings picklists. The schemas below and the command checks share them. */
export const DENSITY_VALUES = ['comfortable', 'compact'] as const
export const GRID_VIEW_VALUES = ['classic', 'dock'] as const
/** Locales shipped in this build, in display order (base locale first). */
export const APP_LOCALES = ['en', 'de', 'fr', 'es', 'pt'] as const satisfies readonly Locales[]
export const LANGUAGE_SETTING_VALUES = ['auto', ...APP_LOCALES] as const
export const BACKGROUND_MODE_VALUES = ['tile', 'fullScreen'] as const
export const BACKGROUND_FIT_VALUES = ['cover', 'contain', 'fill'] as const
export const PLAYBACK_RATE_VALUES = [0.25, 0.5, 1, 1.5, 2] as const
export const PLAYLIST_ORDER_VALUES = ['shuffle', 'sequential'] as const
export const SHADER_QUALITY_VALUES = ['motion', 'detail'] as const

export const DensitySchema = v.picklist(DENSITY_VALUES)
export const GridViewSchema = v.picklist(GRID_VIEW_VALUES)
export const LanguageSettingSchema = v.picklist(LANGUAGE_SETTING_VALUES)
export const BackgroundModeSchema = v.picklist(BACKGROUND_MODE_VALUES)
export const BackgroundFitSchema = v.picklist(BACKGROUND_FIT_VALUES)
export const PlaybackRateSchema = v.picklist(PLAYBACK_RATE_VALUES)
export const PlaylistOrderSchema = v.picklist(PLAYLIST_ORDER_VALUES)
export const ShaderQualitySchema = v.picklist(SHADER_QUALITY_VALUES)

const sharedAutoColorFields = {
  auto: v.optional(v.boolean()),
  color: v.optional(v.string()),
}

const sharedBackgroundFields = {
  opacity: v.optional(v.number()),
  parallax: v.optional(v.boolean()),
  parallaxZoom: v.optional(v.number()),
  ...sharedAutoColorFields,
}

const sharedFitField = {
  fit: v.optional(BackgroundFitSchema),
}

const ColorBackgroundSchema = v.object({
  type: v.literal('color'),
  ...sharedAutoColorFields,
})

const ShaderBackgroundSchema = v.object({
  type: v.literal('shader'),
  shaderId: v.optional(v.string()),
  speed: v.optional(v.number()),
  targetFps: v.optional(v.number()),
  mouseInteraction: v.optional(v.boolean()),
  ...sharedBackgroundFields,
  renderScale: v.optional(v.number()),
  quality: v.optional(ShaderQualitySchema),
  paused: v.optional(v.boolean()),
})

const YoutubeBackgroundSchema = v.object({
  type: v.literal('youtube'),
  url: v.string(),
  ...sharedFitField,
  ...sharedBackgroundFields,
  playbackRate: v.optional(PlaybackRateSchema),
  paused: v.optional(v.boolean()),
  playlistOrder: v.optional(PlaylistOrderSchema),
})

const ImageBackgroundSchema = v.object({
  type: v.literal('image'),
  url: v.string(),
  ...sharedFitField,
  ...sharedBackgroundFields,
})

const SettingsSchema = v.object({
  density: DensitySchema,
  gridView: GridViewSchema,
  showDomains: v.boolean(),
  originalFavicons: v.boolean(),
  reducedMotion: v.boolean(),
  language: LanguageSettingSchema,
  backgroundMode: v.optional(BackgroundModeSchema),
  background: v.variant('type', [
    ShaderBackgroundSchema,
    ImageBackgroundSchema,
    ColorBackgroundSchema,
    YoutubeBackgroundSchema,
  ]),
})

export type Settings = v.InferOutput<typeof SettingsSchema>

export type ShaderBackgroundSettings = Extract<Settings['background'], { type: 'shader' }>
export type ImageBackgroundSettings = Extract<Settings['background'], { type: 'image' }>
export type YoutubeBackgroundSettings = Extract<Settings['background'], { type: 'youtube' }>

export const SETTINGS_DEFAULTS: Settings = {
  density: 'comfortable',
  gridView: 'classic',
  showDomains: true,
  originalFavicons: true,
  reducedMotion: false,
  language: 'auto',
  backgroundMode: 'fullScreen',
  background: {
    type: 'color',
    auto: true,
  },
} as const

export const APPEARANCE_DEFAULTS = {
  size: 'medium',
  colorIndex: 0,
} as const

export const BACKGROUND_DEFAULTS = {
  color: { type: 'color', auto: true, color: undefined },
  image: {
    type: 'image',
    url: '',
    auto: true,
    color: undefined,
    fit: 'cover',
    opacity: 1,
    parallax: false,
    parallaxZoom: 1.5,
  },
  youtube: {
    type: 'youtube',
    url: '',
    fit: 'cover',
    opacity: 1,
    parallax: false,
    parallaxZoom: 1.5,
    playbackRate: 1,
    paused: false,
    playlistOrder: 'shuffle',
    auto: true,
    color: undefined,
  },
  shader: {
    type: 'shader',
    shaderId: 'none',
    speed: 1,
    targetFps: 60,
    opacity: 1,
    mouseInteraction: false,
    parallax: false,
    parallaxZoom: 1.5,
    renderScale: 0.5,
    quality: 'motion',
    auto: true,
    color: undefined,
  },
} satisfies Record<Settings['background']['type'], Settings['background']>

const ENV_PREFIX = 'METROMARK_'

function invalidEnv(key: string, value: string, expected: string): Error {
  return new Error(`Invalid ${key}: ${JSON.stringify(value)} (expected ${expected})`)
}

function parseBooleanEnv(key: string, value: string): boolean {
  if (value === 'true')
    return true
  if (value === 'false')
    return false
  throw invalidEnv(key, value, '"true" or "false"')
}

export function loadSettings(env: Record<string, string | undefined> = import.meta.env): Settings {
  const fromEnv: Partial<Settings> = {}
  const densityEnv = env[`${ENV_PREFIX}DENSITY`]
  if (densityEnv !== undefined) {
    if (densityEnv !== 'comfortable' && densityEnv !== 'compact')
      throw invalidEnv(`${ENV_PREFIX}DENSITY`, densityEnv, '"comfortable" or "compact"')
    fromEnv.density = densityEnv
  }
  const gridViewEnv = env[`${ENV_PREFIX}GRIDVIEW`]
  if (gridViewEnv !== undefined) {
    if (gridViewEnv !== 'classic' && gridViewEnv !== 'dock')
      throw invalidEnv(`${ENV_PREFIX}GRIDVIEW`, gridViewEnv, '"classic" or "dock"')
    fromEnv.gridView = gridViewEnv
  }
  const showDomainsEnv = env[`${ENV_PREFIX}SHOW_DOMAINS`]
  if (showDomainsEnv !== undefined) {
    fromEnv.showDomains = parseBooleanEnv(`${ENV_PREFIX}SHOW_DOMAINS`, showDomainsEnv)
  }
  const originalFaviconsEnv = env[`${ENV_PREFIX}ORIGINAL_FAVICONS`]
  if (originalFaviconsEnv !== undefined) {
    fromEnv.originalFavicons = parseBooleanEnv(`${ENV_PREFIX}ORIGINAL_FAVICONS`, originalFaviconsEnv)
  }
  const reducedMotionEnv = env[`${ENV_PREFIX}REDUCED_MOTION`]
  if (reducedMotionEnv !== undefined) {
    fromEnv.reducedMotion = parseBooleanEnv(`${ENV_PREFIX}REDUCED_MOTION`, reducedMotionEnv)
  }
  const languageEnv = env[`${ENV_PREFIX}LANGUAGE`]
  if (languageEnv !== undefined) {
    const language = LANGUAGE_SETTING_VALUES.find(candidate => candidate === languageEnv)
    if (language === undefined)
      throw invalidEnv(`${ENV_PREFIX}LANGUAGE`, languageEnv, '"auto", "en", "de", "fr", "es" or "pt"')
    fromEnv.language = language
  }
  const shaderIdEnv = env[`${ENV_PREFIX}SHADER_ID`]
  if (shaderIdEnv !== undefined) {
    if (shaderIdEnv.length === 0)
      throw invalidEnv(`${ENV_PREFIX}SHADER_ID`, shaderIdEnv, 'a non-empty shader id')
    fromEnv.background = { type: 'shader', shaderId: shaderIdEnv, quality: 'motion' }
  }

  const merged = {
    ...SETTINGS_DEFAULTS,
    ...fromEnv,
  }
  const result = v.safeParse(SettingsSchema, merged)
  if (!result.success) {
    const issues = v.flatten(result.issues).nested
    throw new Error(`Invalid MetroMark settings: ${JSON.stringify(issues)}`)
  }
  return result.output
}
