import { getT } from '$lib/locale'

const VIDEO_ID = /^[\w-]{11}$/
const PLAYLIST_ID = /^[\w-]{6,64}$/

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
])

export type YoutubeBackgroundTarget
  = | { kind: 'video', videoId: string }
    | { kind: 'playlist', playlistId: string }

function parseYouTubeUrl(value: string): URL | null {
  const trimmed = value.trim()
  if (trimmed === '')
    return null
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  }
  catch {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
    return null
  const host = parsed.hostname.toLowerCase()
  if (!YOUTUBE_HOSTS.has(host))
    return null
  return parsed
}

export function parseYouTubeVideoId(value: string): string | null {
  const parsed = parseYouTubeUrl(value)
  if (parsed === null)
    return null
  const host = parsed.hostname.toLowerCase()
  const segments = parsed.pathname.split('/').filter(segment => segment !== '')
  let candidate: string | null = null
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = segments[0] ?? null
  }
  else if (segments[0] === 'watch') {
    candidate = parsed.searchParams.get('v')
  }
  else if (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live' || segments[0] === 'v') {
    candidate = segments[1] ?? null
  }
  if (candidate === null)
    return null
  candidate = candidate.trim()
  return VIDEO_ID.test(candidate)
    ? candidate
    : null
}

export function parseYouTubePlaylistId(value: string): string | null {
  const parsed = parseYouTubeUrl(value)
  if (parsed === null)
    return null
  const candidate = parsed.searchParams.get('list')
  if (candidate === null)
    return null
  const trimmed = candidate.trim()
  return PLAYLIST_ID.test(trimmed)
    ? trimmed
    : null
}

export function parseYouTubeBackgroundTarget(value: string): YoutubeBackgroundTarget | null {
  const playlistId = parseYouTubePlaylistId(value)
  if (playlistId !== null)
    return { kind: 'playlist', playlistId }
  const videoId = parseYouTubeVideoId(value)
  if (videoId !== null)
    return { kind: 'video', videoId }
  return null
}

export function validateYoutubeUrl(value: string): string {
  const url = value.trim()
  if (url === '')
    return ''
  if (parseYouTubeBackgroundTarget(url) === null)
    throw new Error(getT().backgroundErrors.invalidYoutubeAddress())
  return url
}
