import type { Settings } from '$lib/config'
import { createContext } from 'svelte'

export interface SettingsContext {
  settings: Settings
  busy: boolean
  update: (patch: Partial<Settings>) => void
  focusTab: (tab: string) => void
}

export const [getSettingsContext, setSettingsContext]
  = createContext<() => SettingsContext>()
