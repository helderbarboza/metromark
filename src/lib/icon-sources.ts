// Helpers for the icon-conversion POC. Three icon input sources feed the same
// converter: the browser's local favicon cache, a user-uploaded image file, or
// a custom remote icon URL. Everything here is DOM-free so it stays unit
// testable; canvas pixel access happens in the component.

declare global {
  interface Window {
    chrome?: { runtime?: { getURL?: (path: string) => string } }
    browser?: { runtime?: { getURL?: (path: string) => string } }
  }
}

// Chromium serves favicon requests at 16, 32 or 64 DIP at most
// (IconSize { SIZE_16, SIZE_32, SIZE_64 }); larger requests are served 64px.
const MAX_FAVICON_SIZE = 64

/** True for http(s) page addresses that can have a cached favicon. */
export function isFaviconEligible(pageUrl: string): boolean {
  try {
    const parsed = new URL(pageUrl.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  }
  catch {
    return false
  }
}

/** Clamp a requested favicon size to the browser-supported range. */
export function clampFaviconSize(size: number): number {
  return Math.max(16, Math.min(MAX_FAVICON_SIZE, Math.floor(size) || 64))
}

/**
 * Build a Manifest V3 extension favicon-cache URL for a page.
 * Returns null for blank, malformed, or non-http(s) input, or when the
 * extension runtime URL helper is unavailable (web preview).
 * Loading the URL fails on Firefox (no equivalent scheme); callers must
 * fall back to the default SVG.
 */
export function buildExtensionFaviconUrl(
  pageUrl: string,
  size = 64,
  extensionBase?: string,
  scaleFactor: 1 | 2 = 1,
): string | null {
  const trimmed = pageUrl.trim()
  if (!trimmed)
    return null
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  }
  catch {
    return null
  }
  if (!['http:', 'https:'].includes(parsed.protocol))
    return null
  const base = extensionBase ?? getExtensionFaviconBase()
  if (base == null)
    return null
  const url = new URL(base)
  url.searchParams.set('pageUrl', parsed.href)
  url.searchParams.set('size', String(clampFaviconSize(size)))
  if (scaleFactor === 2)
    url.searchParams.set('scaleFactor', '2x')
  return url.toString()
}

/** Resolve the `/_favicon/` base via the extension runtime when available. */
function getExtensionFaviconBase(): string | null {
  try {
    const getURL = window.chrome?.runtime?.getURL ?? window.browser?.runtime?.getURL
    if (!getURL)
      return null
    return getURL('/_favicon/')
  }
  catch {
    return null
  }
}
