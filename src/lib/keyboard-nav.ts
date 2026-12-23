import type { DialogSpec } from '$lib/components/organisms/editor/dialog-spec'
import type { HistorySummary } from '$lib/types'

export interface KeyboardNavDeps {
  isMenuOpen: () => boolean
  getDialog: () => DialogSpec | null
  closeDialog: () => void
  toggleSettings: () => void
  getQuery: () => string
  clearQuery: () => void
  getUndos: () => HistorySummary[]
  getRedos: () => HistorySummary[]
  isDragging: () => boolean
  onUndo: (id: string) => void
  onRedo: (id: string) => void
  onUp: () => void
  clearSelection: () => void
  focusSearch: () => void
}

/**
 * Board-level keyboard shortcuts for the new tab page.
 *
 * Owns the `kbMenu` flag: Shift+F10 and the Menu key produce a contextmenu
 * whose coordinates still point at the last mouse position, so selectTile
 * and handleContextMenu need to know the event was keyboard-driven.
 */
export class KeyboardNav {
  kbMenu = false

  #deps: KeyboardNavDeps

  constructor(deps: KeyboardNavDeps) {
    this.#deps = deps
  }

  handleKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented)
      return
    const input
      = event.target instanceof Element
        && (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)
          || (event.target instanceof HTMLElement && event.target.isContentEditable))
    if ((event.metaKey || event.ctrlKey) && event.key === ',') {
      event.preventDefault()
      this.#deps.toggleSettings()
      return
    }
    if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu')
      this.kbMenu = true
    const inMenu
      = document.activeElement instanceof Element
        && document.activeElement.closest('[role="menu"]') !== null
    if (this.#deps.isMenuOpen() || inMenu)
      return
    const dialog = this.#deps.getDialog()
    if (dialog) {
      if (dialog.kind === 'settings' && event.key === 'Escape') {
        event.preventDefault()
        this.#deps.closeDialog()
      }
      return
    }
    if (
      !input
      && (event.key === '/'
        || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'))
    ) {
      event.preventDefault()
      this.#deps.focusSearch()
    }
    if (
      !input
      && (event.metaKey || event.ctrlKey)
      && event.key.toLowerCase() === 'z'
    ) {
      if (event.shiftKey) {
        const next = this.#deps.getRedos()[0]
        if (next !== undefined) {
          event.preventDefault()
          this.#deps.onRedo(next.id)
        }
      }
      else {
        const recent = this.#deps.getUndos().at(-1)
        if (recent) {
          event.preventDefault()
          this.#deps.onUndo(recent.id)
        }
      }
    }
    if (!input && event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault()
      this.#deps.onUp()
    }
    if (event.key === 'Escape' && !this.#deps.isDragging()) {
      if (this.#deps.getQuery())
        this.#deps.clearQuery()
      this.#deps.clearSelection()
    }
  }
}
