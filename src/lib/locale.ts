import type { Locales } from '$i18n/i18n-types'
import { setLocale as setSvelteLocale } from '$i18n/i18n-svelte'
import { i18nObject, isLocale } from '$i18n/i18n-util'
import { loadAllLocales } from '$i18n/i18n-util.sync'
import { APP_LOCALES, LANGUAGE_SETTING_VALUES } from '$lib/config'

export { APP_LOCALES }
export type AppLocale = Locales
export type LanguageSetting = 'auto' | AppLocale

export const LANGUAGE_NATIVE_NAMES: Record<AppLocale, string> = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
}

const STORAGE_KEY = 'metromark-language'

export function isLanguageSetting(value: unknown): value is LanguageSetting {
  const values: readonly string[] = LANGUAGE_SETTING_VALUES
  return typeof value === 'string'
    && values.includes(value)
}

function environmentCandidates(): string[] {
  const candidates: string[] = []
  const nav = globalThis.navigator
  if (nav?.languages !== undefined)
    candidates.push(...nav.languages)
  if (nav?.language)
    candidates.push(nav.language)
  try {
    const resolved = new Intl.DateTimeFormat().resolvedOptions().locale
    if (resolved)
      candidates.push(resolved)
  }
  catch {
  }
  return candidates
}

/**
 * Resolve the effective locale for a `language` setting. `auto` (or an
 * unrecognized stored value) infers from the environment: exact match first,
 * then the base language subtag, then English.
 */
export function resolveLocale(setting: string | undefined, candidates?: string[]): AppLocale {
  if (isLanguageSetting(setting) && setting !== 'auto')
    return setting
  const raw = candidates ?? environmentCandidates()
  for (const candidate of raw) {
    const normalized = candidate.trim().toLowerCase()
    if (!normalized)
      continue
    if (isLocale(normalized))
      return normalized
    const base = normalized.split('-')[0]
    if (isLocale(base))
      return base
  }
  return 'en'
}

/** The last persisted `language` setting, for pre-snapshot rendering. Defaults to `auto`. */
export function provisionalLanguageSetting(): LanguageSetting {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (isLanguageSetting(stored))
        return stored
    }
  }
  catch {
  }
  return 'auto'
}

let activeLocale: AppLocale | null = null
let lastPersistedSetting: string | null = null
let localesLoaded = false

function loadLocalesOnce(): void {
  if (!localesLoaded) {
    loadAllLocales()
    localesLoaded = true
  }
}

interface ApplyOptions {
  persist?: boolean
}

export function applyLocale(setting: LanguageSetting | string | undefined, options: ApplyOptions = {}): AppLocale {
  const resolved = resolveLocale(setting)
  const settingValue = isLanguageSetting(setting)
    ? setting
    : 'auto'
  loadLocalesOnce()
  if (activeLocale !== resolved) {
    activeLocale = resolved
    setSvelteLocale(resolved)
  }
  if (typeof document !== 'undefined' && document.documentElement.lang !== resolved)
    document.documentElement.lang = resolved
  if (options.persist !== false && lastPersistedSetting !== settingValue) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, settingValue)
        lastPersistedSetting = settingValue
      }
    }
    catch {
    }
  }
  return resolved
}

/** Translation functions for non-Svelte modules; re-read at every call. */
export function getT() {
  if (activeLocale === null) {
    loadLocalesOnce()
    activeLocale = 'en'
  }
  return i18nObject(activeLocale)
}
