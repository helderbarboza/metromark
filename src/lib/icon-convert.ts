// Silhouette icon conversion: an arbitrary icon image becomes a flat tinted
// silhouette PNG data URL (used by the favicon cache). Production is
// silhouette-only — there are no filled-tile, shape-clipping, or canvas/blob
// outputs.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Alpha below this counts as transparent for range detection. */
export const ALPHA_CUTOFF = 64
export const LUM_CUTOUT_PERCENTILE = 0.7

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/** Anything `processIconImage` can load: file/blob, URL, or drawable. */
export type IconImageSource
  = | Blob
    | string
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap

export interface ProcessIconOptions {
  /** 0xAARRGGBB tint color. */
  tintArgb: number
  /**
   * Transparency handling for near-transparent source pixels (alpha < 64).
   * false (default): force them to opaque tint (flat tile look).
   * true: keep them transparent so the glyph crops to its real shape.
   */
  preserveTransparency?: boolean
}

type DrawableImage
  = | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap

/**
 * Main entry point for frontend use.
 *
 * - File/Blob from `<input type="file">`
 * - string (URL or data URL)
 * - an already-loaded `<img>`, `<canvas>`, or ImageBitmap
 */
/** Convert an icon image to a tinted silhouette PNG data URL. */
export async function processIconImage(
  imageSource: IconImageSource,
  options: ProcessIconOptions,
): Promise<string> {
  const {
    tintArgb,
    preserveTransparency = false,
  } = options

  // 1. Normalize input into a drawable element
  const drawable = await loadDrawable(imageSource)

  // 2. Get intrinsic dimensions of the source
  const { width, height } = getDrawableSize(drawable)

  // 3. Draw into a canvas at intrinsic size (1:1)
  const srcCanvas = createCanvas(width, height)
  get2dContext(srcCanvas).drawImage(drawable, 0, 0, width, height)

  // 4. Run the silhouette pipeline and return it as a PNG data URL.
  const resultCanvas = renderLuminanceSilhouette(srcCanvas, tintArgb, preserveTransparency)
  return resultCanvas.toDataURL('image/png')
}

/** Normalizes any supported input into a drawable (Image/Canvas/ImageBitmap). */
async function loadDrawable(src: IconImageSource): Promise<DrawableImage> {
  if (src instanceof HTMLCanvasElement || src instanceof ImageBitmap) {
    return Promise.resolve(src)
  }
  if (src instanceof HTMLImageElement) {
    if (src.complete)
      return Promise.resolve(src)
    return new Promise<DrawableImage>((resolve, reject) => {
      src.onload = () => resolve(src)
      src.onerror = () =>
        reject(new Error('Failed to load HTMLImageElement'))
    })
  }
  // File / Blob / URL string
  const isBlob = src instanceof Blob
  const url: string = isBlob
    ? URL.createObjectURL(src)
    : src
  return new Promise<DrawableImage>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous' // needed if loading from remote URLs (CORS)
    img.onload = () => {
      if (isBlob)
        URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => reject(new Error('Failed to load image'))
    img.src = url
  })
}

// ---------------------------------------------------------------------------
// Canvas helpers (Bitmap equivalents)
// ---------------------------------------------------------------------------
function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('2d canvas context is not available')
  return ctx
}

// ---------------------------------------------------------------------------
// Canvas size helpers
// ---------------------------------------------------------------------------
function getDrawableSize(drawable: DrawableImage): { width: number, height: number } {
  if (drawable instanceof HTMLImageElement) {
    const w = drawable.naturalWidth || drawable.width
    const h = drawable.naturalHeight || drawable.height
    if (w <= 0 || h <= 0)
      throw new Error('Image has 0 px dimensions (naturalWidth/naturalHeight).')
    return { width: w, height: h }
  }
  if (drawable instanceof HTMLCanvasElement || drawable instanceof ImageBitmap) {
    if (drawable.width <= 0 || drawable.height <= 0)
      throw new Error('Canvas/ImageBitmap has 0 px dimensions.')
    return { width: drawable.width, height: drawable.height }
  }
  throw new Error('Unsupported drawable type for size extraction.')
}

// ---------------------------------------------------------------------------
// renderLuminanceSilhouette
//   Turns an arbitrary icon image into a flat 2-tone silhouette based
//   on a luminance threshold computed from the icon's own min/max luminance.
//   Reads from the source canvas but only writes to a new canvas, so the
//   input is never mutated. Output preserves the source dimensions.
// ---------------------------------------------------------------------------
function renderLuminanceSilhouette(
  srcCanvas: HTMLCanvasElement,
  tintArgb: number,
  preserveTransparency = false,
): HTMLCanvasElement {
  const width = srcCanvas.width
  const height = srcCanvas.height

  const ctx = get2dContext(srcCanvas)
  const imgData = ctx.getImageData(0, 0, width, height)
  const data = imgData.data // RGBA bytes

  // Pass 1: find luminance range among "opaque enough" pixels.
  let minLum = 1
  let maxLum = 0
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a > ALPHA_CUTOFF) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      if (lum < minLum)
        minLum = lum
      if (lum > maxLum)
        maxLum = lum
    }
  }

  const cutoutThreshold = minLum + (maxLum - minLum) * LUM_CUTOUT_PERCENTILE
  const tR = redOf(tintArgb)
  const tG = greenOf(tintArgb)
  const tB = blueOf(tintArgb)

  // Pass 2: binarize into tint-colored vs. transparent cutout.
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a < ALPHA_CUTOFF) {
      if (preserveTransparency) {
        data[i] = 0
        data[i + 1] = 0
        data[i + 2] = 0
        data[i + 3] = 0
      }
      else {
        data[i] = tR
        data[i + 1] = tG
        data[i + 2] = tB
        data[i + 3] = 255
      }
      continue
    }
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    if (lum > cutoutThreshold) {
      data[i] = 0
      data[i + 1] = 0
      data[i + 2] = 0
      data[i + 3] = 0
    }
    else {
      data[i] = tR
      data[i + 1] = tG
      data[i + 2] = tB
      data[i + 3] = 255
    }
  }

  const out = createCanvas(width, height)
  get2dContext(out).putImageData(imgData, 0, 0)
  return out
}

// ---------------------------------------------------------------------------
// Color helpers (Android packs colors as 0xAARRGGBB ints)
// ---------------------------------------------------------------------------

export function alphaOf(argb: number): number {
  return (argb >>> 24) & 0xFF
}
export function redOf(argb: number): number {
  return (argb >>> 16) & 0xFF
}
export function greenOf(argb: number): number {
  return (argb >>> 8) & 0xFF
}
export function blueOf(argb: number): number {
  return argb & 0xFF
}

/**
 * Parse a `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa` CSS hex color into a
 * 0xAARRGGBB int. DOM-free so unit tests can cover the caller migration
 * from CSS strings to ARGB ints without canvas.
 */
export function cssColorToArgb(css: string): number {
  const hex = css.trim().replace(/^#/, '')
  const expand = (h: string) =>
    h
      .split('')
      .map(c => c + c)
      .join('')
  let r: string
  let g: string
  let b: string
  let a = 'ff'
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    [r, g, b] = [hex[0] + hex[0], hex[1] + hex[1], hex[2] + hex[2]]
  }
  else if (/^[0-9a-f]{4}$/i.test(hex)) {
    const e = expand(hex);
    [r, g, b, a] = [
      e.slice(0, 2),
      e.slice(2, 4),
      e.slice(4, 6),
      e.slice(6, 8),
    ]
  }
  else if (/^[0-9a-f]{6}$/i.test(hex)) {
    [r, g, b] = [
      hex.slice(0, 2),
      hex.slice(2, 4),
      hex.slice(4, 6),
    ]
  }
  else if (/^[0-9a-f]{8}$/i.test(hex)) {
    [r, g, b, a] = [
      hex.slice(0, 2),
      hex.slice(2, 4),
      hex.slice(4, 6),
      hex.slice(6, 8),
    ]
  }
  else {
    throw new Error(`Unsupported CSS color "${css}". Use #rgb, #rrggbb, or #rrggbbaa.`)
  }
  return (
    (((Number.parseInt(a, 16) << 24) >>> 0)
      | (Number.parseInt(r, 16) << 16)
      | (Number.parseInt(g, 16) << 8)
      | Number.parseInt(b, 16))
    >>> 0
  )
}

export function colorToCss(argbInt: number): string {
  return `rgba(${redOf(argbInt)},${greenOf(argbInt)},${blueOf(argbInt)},${alphaOf(argbInt) / 255})`
}
