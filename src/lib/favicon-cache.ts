import type { Rgb } from '$lib/dominant-color'
import { extractDominantColor, nearestSwatchIndex } from '$lib/dominant-color'
import { fingerprintBytes, glyphCacheKey, needsRecheck } from '$lib/favicon-policy'
import { loadCachedGlyph, saveCachedGlyph } from '$lib/favicon-store'
import { cssColorToArgb, processIconImage } from '$lib/icon-convert'
import { buildExtensionFaviconUrl, isFaviconEligible } from '$lib/icon-sources'

const convertedCache = new Map<string, string>()
const pendingCache = new Map<string, Promise<string>>()

const faviconCache = new Map<string, string>()
const faviconPendingCache = new Map<string, Promise<string>>()

const dominantCache = new Map<string, Rgb>()

const DOMINANT_TIMEOUT = 5000

/**
 * Load a page's cached favicon and convert it to a Metro-tint silhouette.
 * Fresh cache hits (last verified within 24 h) return the stored glyph with
 * no image fetch at all. Otherwise the source is fingerprinted (16x16 decoded
 * pixels) and only a real change triggers reconversion. Any revalidation
 * failure falls back to the stored glyph; only when nothing is cached does it
 * surface as an error so the caller can render the bundled fallback.
 */
export async function loadConvertedFavicon(
  pageUrl: string,
  tint: string,
): Promise<string> {
  const key = `${pageUrl}|${tint}`
  const hit = convertedCache.get(key)

  if (hit != null)
    return Promise.resolve(hit)

  const pending = pendingCache.get(key)

  if (pending)
    return pending

  const task = (async () => {
    const tintArgb = safeTintToArgb(tint)
    const cacheKey = tintArgb === undefined
      ? undefined
      : glyphCacheKey(pageUrl, tintArgb)
    const cached = cacheKey === undefined
      ? undefined
      : await loadCachedGlyph(cacheKey)
    const now = Date.now()

    if (cached && !needsRecheck(cached.lastChecked, now))
      return finishConverted(key, cached.dataUrl)

    const source = buildExtensionFaviconUrl(pageUrl, 64, undefined, 2)
    if (source == null) {
      if (cached)
        return finishConverted(key, cached.dataUrl)
      throw new Error('No cached favicon available.')
    }

    let img: HTMLImageElement
    try {
      img = await loadSameOriginFaviconImageWithoutCors(source)
    }
    catch (error) {
      if (cached)
        return finishConverted(key, cached.dataUrl)
      throw error
    }

    let fingerprint: number | undefined
    try {
      fingerprint = fingerprintDecodedPixels(img)
    }
    catch {
      fingerprint = undefined
    }

    if (cached && fingerprint !== undefined && fingerprint === cached.fingerprint) {
      void saveCachedGlyph({ ...cached, lastChecked: now })
      return finishConverted(key, cached.dataUrl)
    }

    const dataUrl = await processIconImage(img, {
      tintArgb: cssColorToArgb(tint),
      preserveTransparency: true,
    })
    if (cacheKey !== undefined && fingerprint !== undefined) {
      void saveCachedGlyph({
        key: cacheKey,
        dataUrl,
        created: now,
        fingerprint,
        lastChecked: now,
      })
    }
    return finishConverted(key, dataUrl)
  })()
  pendingCache.set(key, task)
  task.catch(() => {}).finally(() => {
    pendingCache.delete(key)
  })
  return task
}

function safeTintToArgb(tint: string): number | undefined {
  try {
    return cssColorToArgb(tint)
  }
  catch {
    return undefined
  }
}

function finishConverted(key: string, dataUrl: string): string {
  convertedCache.set(key, dataUrl)
  return dataUrl
}

function fingerprintDecodedPixels(img: HTMLImageElement): number {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 16
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('2d canvas context is not available')
  ctx.drawImage(img, 0, 0, 16, 16)
  const { data } = ctx.getImageData(0, 0, 16, 16)
  return fingerprintBytes(data)
}

/** Load a page's cached favicon as a regular data URL (no Metro conversion). */
export async function loadFavicon(
  pageUrl: string,
): Promise<string> {
  const key = pageUrl
  const hit = faviconCache.get(key)

  if (hit != null)
    return Promise.resolve(hit)

  const pending = faviconPendingCache.get(key)

  if (pending)
    return pending

  const task = (async () => {
    const source = buildExtensionFaviconUrl(pageUrl, 64, undefined, 2)
    if (source == null)
      throw new Error('No cached favicon available.')
    const img = await loadSameOriginFaviconImageWithoutCors(source)
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth > 0
      ? img.naturalWidth
      : 64
    canvas.height = img.naturalHeight > 0
      ? img.naturalHeight
      : 64
    const ctx = canvas.getContext('2d')
    if (!ctx)
      throw new Error('2d canvas context is not available')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0)
    const dataUrl = canvas.toDataURL('image/png')
    faviconCache.set(key, dataUrl)
    return dataUrl
  })()
  faviconPendingCache.set(key, task)
  task.catch(() => {}).finally(() => {
    faviconPendingCache.delete(key)
  })
  return task
}

/**
 * Pick the theme swatch nearest to the favicon's dominant color.
 * Returns undefined when the favicon is unavailable, has no usable color,
 * or the palette is empty. Never throws; callers keep the hashed accent.
 */
export async function suggestAccentIndex(
  pageUrl: string,
  swatches: string[],
): Promise<number | undefined> {
  const dominant = await loadDominantFaviconColor(pageUrl)
  if (dominant == null)
    return undefined
  return nearestSwatchIndex(dominant, swatches)
}

async function loadDominantFaviconColor(pageUrl: string): Promise<Rgb | null> {
  const key = pageUrl.trim()
  const hit = dominantCache.get(key)
  if (hit != null)
    return hit
  if (!isFaviconEligible(key))
    return null

  const source = buildExtensionFaviconUrl(key, 64, undefined, 2)
  if (source == null)
    return null

  try {
    const img = await loadImageBefore(source, DOMINANT_TIMEOUT)
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth > 0
      ? img.naturalWidth
      : 64
    canvas.height = img.naturalHeight > 0
      ? img.naturalHeight
      : 64
    const ctx = canvas.getContext('2d')
    if (!ctx)
      return null
    ctx.drawImage(img, 0, 0)
    const dominant = extractDominantColor(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
    if (dominant)
      dominantCache.set(key, dominant)
    return dominant
  }
  catch {
    await new Promise(resolve => setTimeout(resolve, 250))
    try {
      const img = await loadImageBefore(source, DOMINANT_TIMEOUT)
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth > 0
        ? img.naturalWidth
        : 64
      canvas.height = img.naturalHeight > 0
        ? img.naturalHeight
        : 64
      const ctx = canvas.getContext('2d')
      if (!ctx)
        return null
      ctx.drawImage(img, 0, 0)
      const dominant = extractDominantColor(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
      if (dominant)
        dominantCache.set(key, dominant)
      return dominant
    }
    catch {
      return null
    }
  }
}

async function loadImageBefore(source: string, timeout: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The favicon took too long to load.')),
      timeout,
    )
    loadSameOriginFaviconImageWithoutCors(source).then(
      (image) => {
        clearTimeout(timer)
        resolve(image)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

async function loadSameOriginFaviconImageWithoutCors(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('The favicon could not be loaded.'))
    img.src = source
  })
}
