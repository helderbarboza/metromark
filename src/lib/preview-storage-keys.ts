/**
 * localStorage keys shared by the web preview entry (`src/preview.ts`) and
 * the preview adapter. Keep the values byte-identical: e2e tests and seeded
 * profiles address the same storage directly.
 */
export const PREVIEW_TREE_KEY = 'metromark.preview.bookmarks.v1'
export const PREVIEW_DATA_KEY = 'metromark.preview.presentation.v1'
export const PREVIEW_HISTORY_KEY = 'metromark.preview.history.v1'
export const PREVIEW_MODE_KEY = 'mode-watcher-mode'
export const PREVIEW_THEME_KEY = 'mode-watcher-theme'
export const PREVIEW_THEME_SELECTIONS_KEY = 'app-theme-selections'
export const PREVIEW_PROFILE_KEY = 'metromark.preview.profile'
