import type { Preview } from '@storybook/svelte'
import { applyLocale } from '../src/lib/locale'
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME, getTheme, THEMES } from '../src/lib/themes.js'
import steamFaviconUrl from './steam-favicon.ico?url'
import ThemeDecorator from './ThemeDecorator.svelte'
import '../src/styles.css'

applyLocale('en', { persist: false })

/*
Storybook has no browser favicon cache (the web preview has no extension
runtime), so point tile icons at one fixed sample favicon. The normal
conversion pipeline still tints it and falls back to the bundled SVG if
loading fails. Source: https://store.steampowered.com/favicon.ico
*/
const storybookFavicon = new URL(steamFaviconUrl, window.location.href).href
window.chrome = {
  ...window.chrome,
  runtime: {
    getURL: () => storybookFavicon,
  },
}

if (typeof document !== 'undefined' && !document.getElementById('storybook-theme-canvas')) {
  const style = document.createElement('style')
  style.id = 'storybook-theme-canvas'
  style.textContent = '.docs-story { background: var(--background) !important; }'
  document.head.appendChild(style)
}

const preview: Preview = {
  parameters: {
    layout: 'centered',
    a11y: {
      test: 'error',
      config: {
        rules: [
          { id: 'region', enabled: false },
        ],
      },
    },
  },
  globalTypes: {
    theme: {
      description: 'Metro theme',
      toolbar: {
        title: 'Theme',
        icon: 'paintbrush',
        dynamicTitle: true,
        items: THEMES.map(t => ({ value: t.name, title: t.label })),
      },
    },
  },
  initialGlobals: { theme: 'catppuccin-mocha' },
  decorators: [
    (StoryFn, context) => {
      const theme = typeof context.globals.theme === 'string'
        ? context.globals.theme
        : DEFAULT_DARK_THEME
      const entry = getTheme(theme) ?? getTheme(DEFAULT_DARK_THEME)
      if (entry && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('mode-watcher-mode', entry.mode)
          window.localStorage.setItem('mode-watcher-theme', entry.name)
          window.localStorage.setItem(
            'app-theme-selections',
            JSON.stringify({ light: DEFAULT_LIGHT_THEME, dark: entry.name }),
          )
        }
        catch {
        }
      }
      return {
        Component: ThemeDecorator,
        props: {
          theme,
          story: StoryFn(),
        },
      }
    },
  ],
}
export default preview
