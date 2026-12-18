import process from 'node:process'
import { fileURLToPath } from 'node:url'

const libDir = fileURLToPath(new URL('../src/lib', import.meta.url))

const i18nDir = fileURLToPath(new URL('../src/i18n', import.meta.url))

/** `resolve.alias` entries shared by vite, vitest and the wxt extension build. */
export const libAlias = { $lib: libDir, $i18n: i18nDir }

/** Build-time wiring of the `METROMARK_*` environment variables, shared by the preview and extension builds. */
export const metromarkDefines = {
  'import.meta.env.METROMARK_DENSITY': JSON.stringify(process.env.METROMARK_DENSITY),
  'import.meta.env.METROMARK_GRIDVIEW': JSON.stringify(process.env.METROMARK_GRIDVIEW),
  'import.meta.env.METROMARK_SHOW_DOMAINS': JSON.stringify(process.env.METROMARK_SHOW_DOMAINS),
  'import.meta.env.METROMARK_ORIGINAL_FAVICONS': JSON.stringify(process.env.METROMARK_ORIGINAL_FAVICONS),
  'import.meta.env.METROMARK_REDUCED_MOTION': JSON.stringify(process.env.METROMARK_REDUCED_MOTION),
  'import.meta.env.METROMARK_SHADER_ID': JSON.stringify(process.env.METROMARK_SHADER_ID),
  'import.meta.env.METROMARK_LANGUAGE': JSON.stringify(process.env.METROMARK_LANGUAGE),
}
