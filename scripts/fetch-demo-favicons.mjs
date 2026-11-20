// Fetches the real favicons of every host referenced in src/lib/demo-spec.ts
// and rewrites src/lib/demo-favicons.ts with data URLs.
// Run this when the demo bookmark list changes. Demo favicons are bundled so the
// web preview renders real site icons with no network requests at runtime.
import { Buffer } from 'node:buffer'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { DEMO_PROFILE_SPECS } from '../src/lib/demo-spec.ts'

const OUTPUT = path.resolve('src/lib/demo-favicons.ts')
const TIMEOUT_MS = 15_000

function* urlsOf(nodes) {
  for (const node of nodes) {
    if ('children' in node)
      yield* urlsOf(node.children)
    else
      yield node.url
  }
}

function hostsFromSpecs(specs) {
  const hosts = new Set()
  for (const spec of specs) {
    for (const url of [...urlsOf(spec.bar), ...urlsOf(spec.other), ...urlsOf(spec.mobile ?? [])]) {
      try {
        const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
        if (host)
          hosts.add(host)
      }
      catch {
        // Skip URLs that do not parse; the demo data is validated by tests anyway.
      }
    }
  }
  return [...hosts].sort()
}

async function fetchImage(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'follow',
  })
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`)
  const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!contentType.startsWith('image/'))
    throw new Error(`unexpected content-type "${contentType}"`)
  const body = Buffer.from(await response.arrayBuffer())
  if (body.length < 100)
    throw new Error('icon is too small to be real')
  return { contentType, body }
}

function sources(host) {
  return [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`,
    `https://${host}/favicon.ico`,
  ]
}

const hosts = hostsFromSpecs(DEMO_PROFILE_SPECS)
console.log(`Found ${hosts.length} hosts in src/lib/demo-spec.ts`)

const results = new Map()
const failures = []
for (const host of hosts) {
  let found = null
  for (const candidate of sources(host)) {
    try {
      found = await fetchImage(candidate)
      break
    }
    catch (error) {
      found = null
      void error
    }
  }
  if (found) {
    results.set(host, `data:${found.contentType};base64,${found.body.toString('base64')}`)
    console.log(`ok   ${host} (${Math.round(found.body.length / 1024)} KB, ${found.contentType})`)
  }
  else {
    failures.push(host)
    console.warn(`MISS ${host} (will render the fallback globe)`)
  }
}

const entries = [
  ...results.entries(),
]
  .map(([host, dataUrl]) => `  '${host}': '${dataUrl}',`)
  .join('\n')

const output = `const DEMO_FAVICONS: Readonly<Record<string, string>> = {
${entries}
}

export function demoFaviconFor(pageUrl: string): string | undefined {
  try {
    const host = new URL(pageUrl).hostname.replace(/^www\\./, '').toLowerCase()
    return DEMO_FAVICONS[host]
  }
  catch {
    return undefined
  }
}
`

await writeFile(OUTPUT, output)
const totalKb = [
  ...results.values(),
].reduce((sum, url) => sum + url.length, 0) / 1024
console.log(`\nWrote ${OUTPUT}`)
console.log(`${entries.length} favicons, ${Math.round(totalKb)} KB total`)
if (failures.length > 0)
  console.warn(`Missing (${failures.length}): ${failures.join(', ')}`)
process.exit(0)
