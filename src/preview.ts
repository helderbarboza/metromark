import { createPreviewClient } from '$lib/adapters/preview'
import { loadSettings } from '$lib/config'
import { DEMO_PROFILES, isDemoProfileId } from '$lib/demo-profiles'
import {
  PREVIEW_DATA_KEY,
  PREVIEW_MODE_KEY,
  PREVIEW_PROFILE_KEY,
  PREVIEW_THEME_KEY,
  PREVIEW_THEME_SELECTIONS_KEY,
  PREVIEW_TREE_KEY,
} from '$lib/preview-storage-keys'
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME } from '$lib/themes'
import { mount } from 'svelte'
import App from './App.svelte'
import './styles.css'

/**
 * Seed one seeded profile before the app mounts. Runs once per profile switch
 * (the marker key records the last seeded profile), so repeat visits keep any
 * local edits while switching profiles reseeds from scratch.
 */
function seedProfile() {
  try {
    const requested = new URLSearchParams(window.location.search).get('profile')
    if (!isDemoProfileId(requested)) {
      if (requested !== null && requested !== '')
        console.warn(`Unknown demo profile "${requested}"; showing the default demo.`)
      return
    }
    if (localStorage.getItem(PREVIEW_PROFILE_KEY) === requested)
      return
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
    localStorage.setItem(PREVIEW_PROFILE_KEY, profile.id)
  }
  catch (error) {
    console.warn('Failed to seed demo profile; showing the default demo.', error)
  }
}

seedProfile()

const settings = loadSettings()
// Suppress the preview-only "Demo" badge for published captures (`&clean=1`).
const hideDemoBadge = new URLSearchParams(window.location.search).get('clean') === '1'
mount(App, {
  target: document.getElementById('app')!,
  props: {
    client: createPreviewClient(settings),
    hideDemoBadge,
  },
})
