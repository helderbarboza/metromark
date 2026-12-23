import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME, THEMES } from '../src/lib/themes.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')

const BASE_SLOTS = [
  '00',
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '0A',
  '0B',
  '0C',
  '0D',
  '0E',
  '0F',
]

function luminance(hex) {
  const [r, g, b] = [
    hex.slice(1, 3),
    hex.slice(3, 5),
    hex.slice(5, 7),
  ]
    .map(v => Number.parseInt(v, 16) / 255)
    .map(v => (v <= 0.03928
      ? v / 12.92
      : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a, b) {
  const [hi, lo] = [
    luminance(a),
    luminance(b),
  ].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function mixHex(fg, bg, t) {
  const channels = [0, 2, 4].map((offset) => {
    const a = Number.parseInt(fg.slice(1 + offset, 3 + offset), 16)
    const b = Number.parseInt(bg.slice(1 + offset, 3 + offset), 16)
    return Math.round(a + (b - a) * t)
  })
  return `#${channels.map(v => v.toString(16).padStart(2, '0')).join('')}`
}

const MIN_CONTRAST = 4.5

function foreground(theme) {
  return theme.foregroundOverride ?? theme.base05
}

function surfaces(theme) {
  return [theme.base00, theme.base01]
}

function passesContrast(color, surfaceList) {
  return surfaceList.every(surface => contrastRatio(color, surface) >= MIN_CONTRAST)
}

function assertContrast(color, surfaceList, role, themeName) {
  if (!passesContrast(color, surfaceList)) {
    const worst = Math.min(...surfaceList.map(surface => contrastRatio(color, surface)))
    throw new Error(`Theme ${themeName}: ${role} reaches only ${worst.toFixed(2)}:1 against a surface, below ${MIN_CONTRAST}:1`)
  }
}

function searchToward(base, target, surfaceList) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (passesContrast(mixHex(base, target, mid), surfaceList))
      lo = mid
    else
      hi = mid
  }
  return {
    color: mixHex(base, target, lo),
    distance: lo,
  }
}

function searchAway(base, extreme, surfaceList) {
  if (!passesContrast(mixHex(base, extreme, 1), surfaceList))
    return null
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (passesContrast(mixHex(base, extreme, mid), surfaceList))
      hi = mid
    else
      lo = mid
  }
  return {
    color: mixHex(base, extreme, hi),
    distance: hi,
  }
}

function mutedForeground(base, surfaceList, themeName) {
  const nearestSurface = surfaceList.reduce((a, b) => contrastRatio(base, a) <= contrastRatio(base, b)
    ? a
    : b)
  if (passesContrast(base, surfaceList))
    return searchToward(base, nearestSurface, surfaceList).color
  const candidates = ['#000000', '#ffffff']
    .map(extreme => searchAway(base, extreme, surfaceList))
    .filter(candidate => candidate !== null)
    .sort((a, b) => a.distance - b.distance)
  if (candidates.length === 0)
    throw new Error(`Theme ${themeName}: muted foreground cannot reach ${MIN_CONTRAST}:1 against every surface`)
  return candidates[0].color
}

function themeBlock(theme) {
  const surfaceList = surfaces(theme)
  const text = foreground(theme)
  assertContrast(text, surfaceList, 'foreground', theme.name)
  const selector = theme.mode === 'light'
    ? `:root[data-theme='${theme.name}'],\n.theme-preview[data-theme='${theme.name}'] {`
    : `.dark[data-theme='${theme.name}'],\n.theme-preview.dark[data-theme='${theme.name}'] {`
  const vars = [
    `  --background: ${theme.base00};`,
    `  --card: ${theme.base01};`,
    `  --accent: ${theme.base02};`,
    `  --border: ${theme.base02};`,
    `  --foreground: ${text};`,
    `  --muted-foreground: ${mutedForeground(text, surfaceList, theme.name)};`,
    `  --primary: ${theme.base0D};`,
    `  --primary-foreground: ${theme.base00};`,
    ...BASE_SLOTS.map(slot => `  --base${slot}: ${theme[`base${slot}`]};`),
  ]
  return `${selector}\n${vars.join('\n')}\n}`
}

function generateStylesRegion() {
  return `${THEMES.map(themeBlock).join('\n\n')}\n`
}

function generateInitModeRegion() {
  const lines = [
    `  var DEFAULT_LIGHT_THEME = '${DEFAULT_LIGHT_THEME}'`,
    `  var DEFAULT_DARK_THEME = '${DEFAULT_DARK_THEME}'`,
    '  var THEME_COLORS = {',
    ...THEMES.map(theme => `    '${theme.name}': '${theme.base00}',`),
    '  }',
  ]
  return `${lines.join('\n')}\n`
}

function replaceRegion(content, beginMarker, endMarker, replacement) {
  const begin = content.indexOf(beginMarker)
  if (begin === -1)
    throw new Error(`Begin marker not found: ${beginMarker}`)
  const beginLineEnd = content.indexOf('\n', begin) + 1
  const end = content.indexOf(endMarker, beginLineEnd)
  if (end === -1)
    throw new Error(`End marker not found: ${endMarker}`)
  return content.slice(0, beginLineEnd) + replacement + content.slice(end)
}

const targets = [
  {
    file: 'src/styles.css',
    begin: '/* BEGIN GENERATED THEMES',
    end: '/* END GENERATED THEMES */',
    generate: generateStylesRegion,
  },
  {
    file: 'public/init-mode.js',
    begin: '  // BEGIN GENERATED THEME COLORS',
    end: '  // END GENERATED THEME COLORS',
    generate: generateInitModeRegion,
  },
]

let failed = false
for (const { file, begin, end, generate } of targets) {
  const target = path.join(root, file)
  const current = await readFile(target, 'utf8')
  const next = replaceRegion(current, begin, end, generate())
  if (check) {
    if (next !== current) {
      console.error(`${file} is out of date. Run \`npm run generate:themes\`.`)
      failed = true
    }
    continue
  }
  if (next !== current) {
    await writeFile(target, next)
    console.log(`${file}: updated`)
  }
  else {
    console.log(`${file}: unchanged`)
  }
}
if (failed)
  process.exit(1)
