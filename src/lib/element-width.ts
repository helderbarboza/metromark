import type { Attachment } from 'svelte/attachments'

/**
 * Svelte 5 attachment that reports an element's width on mount and on resize.
 * Use it as a JS alternative to CSS container queries when rendering depends on
 * the element's own size rather than the viewport.
 */
export function observeWidth(onWidth: (width: number) => void): Attachment<HTMLElement> {
  return (element) => {
    onWidth(element.getBoundingClientRect().width)
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined)
        onWidth(entry.contentRect.width)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }
}
