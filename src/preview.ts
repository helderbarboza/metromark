import { createPreviewClient } from '$lib/adapters/preview'
import { loadSettings } from '$lib/config'
import { DEMO_PROFILES, isDemoProfileId } from '$lib/demo-profiles'
import {
  PREVIEW_DATA_KEY,
  PREVIEW_MODE_KEY,
  PREVIEW_THEME_KEY,
  PREVIEW_THEME_SELECTIONS_KEY,
  PREVIEW_TREE_KEY,
} from '$lib/preview-storage-keys'
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME } from '$lib/themes'
import { mount } from 'svelte'
import App from './App.svelte'
import './styles.css'

const RELOAD_KEY = 'metromark.preview.rebooted'

function seedProfile() {
  try {
    const requested = new URLSearchParams(window.location.search).get('profile')
    if (!isDemoProfileId(requested)) {
      if (requested !== null && requested !== '')
        console.warn(`Unknown demo profile "${requested}"; showing the default demo.`)
      return
    }
    const profile = DEMO_PROFILES[requested]
    localStorage.setItem(PREVIEW_TREE_KEY, JSON.stringify(profile.tree()))
    localStorage.setItem(PREVIEW_DATA_KEY, JSON.stringify(profile.data()))
    localStorage.setItem(PREVIEW_MODE_KEY, profile.mode)
    localStorage.setItem(PREVIEW_THEME_KEY, profile.theme)
    localStorage.setItem(PREVIEW_THEME_SELECTIONS_KEY, JSON.stringify({
      light: profile.mode === 'light'
        ? profile.theme
        : DEFAULT_LIGHT_THEME,
      dark: profile.mode === 'dark'
        ? profile.theme
        : DEFAULT_DARK_THEME,
    }))
  }
  catch (error) {
    console.warn('Failed to seed demo profile; showing the default demo.', error)
  }
}

function ensureFreshBoot(): boolean {
  let bootToken = 'default'
  try {
    bootToken = new URLSearchParams(window.location.search).get('profile') ?? 'default'
  }
  catch {
  }
  try {
    if (sessionStorage.getItem(RELOAD_KEY) === bootToken) {
      sessionStorage.removeItem(RELOAD_KEY)
      return false
    }
    localStorage.clear()
    sessionStorage.setItem(RELOAD_KEY, bootToken)
  }
  catch {
    return false
  }
  seedProfile()
  window.location.reload()
  return true
}

const reloadPending = ensureFreshBoot()

if (!reloadPending) {
  const settings = loadSettings()
  const hideDemoBadge = new URLSearchParams(window.location.search).get('clean') === '1'
  mount(App, {
    target: document.getElementById('app')!,
    props: {
      client: createPreviewClient(settings),
      hideDemoBadge,
    },
  })
}
