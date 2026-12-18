export const ALPHA_CUTOFF = 64
export const LUM_CUTOUT_PERCENTILE = 0.7

export type IconImageSource
  = | Blob
    | string
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap

export interface ProcessIconOptions {
  tintArgb: number
  preserveTransparency?: boolean
}

type DrawableImage
  = | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap

/** Convert an icon image to a tinted silhouette PNG data URL. */
export async function processIconImage(
  imageSource: IconImageSource,
  options: ProcessIconOptions,
): Promise<string> {
  const {
    tintArgb,
    preserveTransparency = false,
  } = options

  const drawable = await loadDrawable(imageSource)

  const { width, height } = getDrawableSize(drawable)

  const srcCanvas = createCanvas(width, height)
  get2dContext(srcCanvas).drawImage(drawable, 0, 0, width, height)

  const resultCanvas = renderLuminanceSilhouette(srcCanvas, tintArgb, preserveTransparency)
  return resultCanvas.toDataURL('image/png')
}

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
  const isBlob = src instanceof Blob
  const url: string = isBlob
    ? URL.createObjectURL(src)
    : src
  return new Promise<DrawableImage>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (isBlob)
        URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => reject(new Error('Failed to load image'))
    img.src = url
  })
}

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

function renderLuminanceSilhouette(
  srcCanvas: HTMLCanvasElement,
  tintArgb: number,
  preserveTransparency = false,
): HTMLCanvasElement {
  const width = srcCanvas.width
  const height = srcCanvas.height

  const ctx = get2dContext(srcCanvas)
  const imgData = ctx.getImageData(0, 0, width, height)
  const data = imgData.data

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
