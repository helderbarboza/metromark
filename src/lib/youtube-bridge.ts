import type { PlaylistCursorStore } from '$lib/playlist-cursor'

/** How a playlist picks its starting video when a page loads. */
export type PlaylistOrder = 'shuffle' | 'sequential'

const YT_STATE = Object.freeze({
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const)

export type YtStateName = 'unstarted' | 'ended' | 'playing' | 'paused' | 'buffering' | 'cued'

const STATE_LABEL: Record<string, YtStateName> = {
  '-1': 'unstarted',
  '0': 'ended',
  '1': 'playing',
  '2': 'paused',
  '3': 'buffering',
  '5': 'cued',
}

/**
 * The one genuinely unknown thing here: how the widget learns which origin to
 * trust as its controller. It normally reads the `origin` embed parameter, or
 * falls back to the referring document. A `chrome-extension://` origin is
 * neither obviously allowed nor obviously rejected, so we try all three shapes
 * in order and keep the first one that answers. Each attempt costs one iframe
 * reload (about 1 s) and only happens if the previous one went silent.
 */
export const HANDSHAKES = Object.freeze([
  {
    id: 'origin',
    label: 'origin=<page origin>',
    origin: true,
    referrer: false,
  },
  {
    id: 'referrer',
    label: 'widget_referrer only',
    origin: false,
    referrer: true,
  },
  {
    id: 'bare',
    label: 'no origin hint',
    origin: false,
    referrer: false,
  },
] as const)

export type LoopMode = 'native' | 'js' | 'off'

const BASE_PARAMS = Object.freeze({
  enablejsapi: '1',
  autoplay: '1',
  mute: '1',
  controls: '0',
  playsinline: '1',
  rel: '0',
  iv_load_policy: '3',
  disablekb: '1',
  fs: '0',
  cc_load_policy: '3',
  hl: 'en',
} as const)

const PING_DELAYS = [0, 100, 300, 700, 1200] as const

const ORIGIN_ALLOWLIST: readonly string[] = Object.freeze([
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
  'https://m.youtube.com',
])

function safeParse(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed
  }
  catch {
    return null
  }
}

function parsePlaybackRate(rate: number | undefined): number | null {
  return typeof rate === 'number' && [0.25, 0.5, 1, 1.5, 2].includes(rate)
    ? rate
    : null
}

function isPlayerResponse(data: unknown): data is PlayerResponse {
  if (typeof data !== 'object' || data === null)
    return false
  if (!('event' in data))
    return false
  return typeof data.event === 'string'
}

function clean(params: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    if (value === '')
      continue
    out[key] = value
  }
  return out
}

export interface BridgeSnapshot {
  mounted: boolean
  apiReady: boolean
  handshake: string
  attempt: string
  state: YtStateName | 'loading'
  intended: 'playing' | 'paused' | null
  playerState: number | null
  currentTime: number
  duration: number
  loaded: number
  muted: boolean
  volume: number
  loopMode: LoopMode
  messageOrigin: string
  src: string
  playbackRate: number
  error: string | null
}

export interface BridgeOptions {
  videoId?: string
  playlistId?: string
  playlistOrder?: PlaylistOrder
  playlistCursor?: PlaylistCursorStore
  host?: string
  loopMode?: LoopMode
  muted?: boolean
  volume?: number
  autoplay?: boolean
  playbackRate?: number
  readyTimeout?: number
  targetOrigin?: string
  onEvent?: (snapshot: BridgeSnapshot) => void
  target?: BridgeMessageTarget
}

export interface BridgeMessageEvent {
  source: unknown
  origin: string
  data: unknown
}

export interface BridgeMessageTarget {
  addEventListener: (type: 'message', listener: (event: BridgeMessageEvent) => void) => void
  removeEventListener: (type: 'message', listener: (event: BridgeMessageEvent) => void) => void
  location?: { origin?: string, href?: string }
}

export interface BridgeFrame {
  contentWindow: { postMessage: (message: string, targetOrigin: string) => void } | null
  setAttribute: (name: string, value: string) => void
  getAttribute: (name: string) => string | null
  addEventListener: (type: 'load', listener: () => void) => void
}

interface PlayerResponse {
  event: string
  info?: Record<string, unknown>
  playerState?: number
  state?: number
}

/**
 * The bridge itself; used by the YoutubeBackground component. Everything happens
 * through postMessage to the iframe's contentWindow — no remote scripts load
 * into the extension page.
 */
export class YoutubeBackgroundBridge {
  #frame: BridgeFrame
  #opts: {
    videoId: string | null
    playlistId: string | null
    playlistOrder: PlaylistOrder
    playlistCursor: PlaylistCursorStore | null
    host: string
    targetOrigin: string
    readyTimeout: number
    loopMode: LoopMode
    muted: boolean
    volume: number
    autoplay: boolean
    playbackRate: number
    onEvent: (snapshot: BridgeSnapshot) => void
  }

  #target: BridgeMessageTarget
  #onMessageBound: (event: BridgeMessageEvent) => void
  #onLoadBound: () => void
  #mounted = false
  #ready = false
  #hsIndex = 0
  #info: Record<string, unknown> = {}
  #pings: ReturnType<typeof setTimeout>[] = []
  #deadline: ReturnType<typeof setTimeout> | null = null
  #shuffleTimer: ReturnType<typeof setTimeout> | null = null
  #shufflePending = false
  #pending = new Map<string, unknown[]>()
  #resumeAt = 0
  #intent: 'playing' | 'paused' | null = null
  #srcOrigin = ''
  #note = ''
  #error: string | null = null

  static readonly SHUFFLE_FALLBACK_MS = 1500

  constructor(frame: BridgeFrame, options: BridgeOptions) {
    const videoId = options.videoId ?? null
    const playlistId = options.playlistId ?? null
    if (videoId === null && playlistId === null)
      throw new Error('Pass either a videoId or a playlistId.')
    if (videoId !== null && playlistId !== null)
      throw new Error('Pass a videoId or a playlistId, not both.')
    if (videoId !== null && !/^[\w\-]{11}$/.test(videoId))
      throw new Error('Invalid YouTube video ID.')
    if (playlistId !== null && !/^[\w-]{6,64}$/.test(playlistId))
      throw new Error('Invalid YouTube playlist ID.')
    this.#frame = frame
    this.#opts = {
      videoId,
      playlistId,
      playlistOrder: options.playlistOrder === 'sequential'
        ? 'sequential'
        : 'shuffle',
      playlistCursor: options.playlistCursor ?? null,
      host: options.host ?? 'https://www.youtube-nocookie.com',
      targetOrigin: options.targetOrigin ?? '*',
      readyTimeout: options.readyTimeout ?? 4000,
      loopMode: options.loopMode ?? 'native',
      muted: options.muted ?? true,
      volume: options.volume ?? 50,
      autoplay: options.autoplay ?? true,
      playbackRate: parsePlaybackRate(options.playbackRate) ?? 1,
      onEvent: options.onEvent ?? (() => {}),
    }
    this.#target = options.target
      ?? (typeof window !== 'undefined'
        ? window
        : ({
            addEventListener: () => {},
            removeEventListener: () => {},
          } satisfies BridgeMessageTarget))
    this.#onMessageBound = (event: BridgeMessageEvent) => this.#handleMessage(event)
    this.#onLoadBound = () => this.#onFrameLoad()
  }

  mount(): void {
    if (this.#mounted)
      return
    this.#mounted = true
    this.#hsIndex = 0
    this.#note = ''
    this.#error = null
    this.#shufflePending = false
    this.#target.addEventListener('message', this.#onMessageBound)
    this.#frame.addEventListener('load', this.#onLoadBound)
    this.#navigate()
    this.#emit()
  }

  unmount(): void {
    if (!this.#mounted)
      return
    this.#mounted = false
    this.#ready = false
    this.#clearTimers()
    this.#info = {}
    this.#target.removeEventListener('message', this.#onMessageBound)
    this.#frame.setAttribute('src', 'about:blank')
    this.#emit()
  }

  play(): void {
    this.#intent = 'playing'
    this.#cmd('playVideo')
  }

  pause(): void {
    this.#intent = 'paused'
    this.#cmd('pauseVideo')
  }

  toggle(): void {
    const playing = this.#intent === null
      ? this.is('playing')
      : this.#intent === 'playing'
    if (playing)
      this.pause()
    else
      this.play()
  }

  seekTo(seconds: number): void {
    const t = Math.round(Math.max(0, Number(seconds) || 0) * 1000) / 1000
    this.#cmd('seekTo', t, true)
    this.#info.currentTime = t
    this.#emit()
  }

  seekBy(delta: number): void { this.seekTo((Number(this.#info.currentTime) || 0) + delta) }

  setMuted(muted: boolean): void {
    this.#opts.muted = !!muted
    this.#cmd(muted ? 'mute' : 'unMute')
    this.#info.muted = this.#opts.muted
    this.#emit()
  }

  setVolume(volume: number): void {
    this.#opts.volume = Math.min(100, Math.max(0, Math.round(Number(volume) || 0)))
    if (this.#opts.volume > 0)
      this.setMuted(false)
    this.#cmd('setVolume', this.#opts.volume)
    this.#info.volume = this.#opts.volume
    this.#emit()
  }

  setPlaybackRate(rate: number): void {
    const parsed = parsePlaybackRate(rate)
    if (parsed === null)
      return
    this.#opts.playbackRate = parsed
    this.#cmd('setPlaybackRate', parsed)
    this.#emit()
  }

  setLoopMode(mode: LoopMode): void {
    if (mode === this.#opts.loopMode || !['native', 'js', 'off'].includes(mode))
      return
    this.#opts.loopMode = mode
    if (!this.#mounted)
      return
    this.#resumeAt = Number(this.#info.currentTime) || 0
    this.#navigate()
    this.#emit()
  }

  get apiReady(): boolean { return this.#ready }

  is(state: YtStateName): boolean {
    return STATE_LABEL[String(this.#info.playerState)] === state
  }

  get snapshot(): BridgeSnapshot {
    const raw = this.#info.playerState
    const state = typeof raw === 'number'
      ? raw
      : undefined
    const src = this.#frame.getAttribute('src')
    return {
      mounted: this.#mounted,
      apiReady: this.#ready,
      handshake: this.#ready
        ? HANDSHAKES[this.#hsIndex].label
        : `no answer — tried ${HANDSHAKES[this.#hsIndex].label}${this.#note
          ? ` (${this.#note})`
          : ''}`,
      attempt: `${this.#hsIndex + 1}/${HANDSHAKES.length}`,
      state: STATE_LABEL[String(state)] ?? 'loading',
      intended: this.#intent,
      playerState: state ?? null,
      currentTime: Number(this.#info.currentTime) || 0,
      duration: Number(this.#info.duration) || 0,
      loaded: Number(this.#info.videoLoadedFraction) || 0,
      muted: Boolean(this.#info.muted ?? this.#opts.muted),
      volume: Number(this.#info.volume ?? this.#opts.volume),
      loopMode: this.#opts.loopMode,
      messageOrigin: this.#srcOrigin === ''
        ? '—'
        : this.#srcOrigin,
      src: src === null || src === ''
        ? 'not mounted'
        : src,
      error: this.#error,
      playbackRate: Number(this.#info.playbackRate ?? this.#opts.playbackRate),
    }
  }

  #pageOrigin(): { origin?: string, href?: string } {
    const injected = this.#target.location
    if (injected)
      return injected
    if (typeof window !== 'undefined')
      return { origin: window.location.origin, href: window.location.href }
    return {}
  }

  #buildSrc(handshake: (typeof HANDSHAKES)[number]): string {
    const { videoId, playlistId, host, loopMode, muted, volume, autoplay } = this.#opts
    const location = this.#pageOrigin()
    const params = clean({
      ...BASE_PARAMS,
      autoplay: autoplay ? '1' : '0',
      mute: muted ? '1' : '0',
      start: this.#resumeAt > 1
        ? String(Math.floor(this.#resumeAt))
        : '',
      loop: loopMode === 'native'
        ? '1'
        : '',
      playlist: loopMode === 'native' && videoId !== null
        ? videoId
        : '',
      list: playlistId ?? '',
      origin: handshake.origin
        ? (location.origin ?? '')
        : '',
      widget_referrer: handshake.referrer
        ? (location.href ?? '')
        : '',
    })
    if (!muted)
      this.#pending.set('setVolume', [volume])
    const qs = new URLSearchParams(params).toString()
    const path = playlistId === null
      ? `/embed/${videoId}`
      : '/embed/videoseries'
    return `${host}${path}?${qs}`
  }

  #navigate(): void {
    this.#ready = false
    this.#info = {}
    this.#intent = null
    this.#srcOrigin = ''
    this.#clearTimers()
    this.#frame.setAttribute('src', this.#buildSrc(HANDSHAKES[this.#hsIndex]))
  }

  #onFrameLoad(): void {
    if (!this.#mounted)
      return
    const src = this.#frame.getAttribute('src') ?? ''
    if (!src.includes('/embed/'))
      return

    PING_DELAYS.forEach((delay, index) => {
      this.#pings.push(setTimeout(() => {
        this.#post(index % 2 === 0
          ? { event: 'listening', id: 'ytbg', channel: 'widget' }
          : { event: 'listening', id: 'ytbg' })
      }, delay))
    })

    this.#deadline = setTimeout(() => this.#handshakeFailed('no reply'), this.#opts.readyTimeout)
  }

  #markReady(): void {
    if (this.#ready)
      return
    this.#ready = true
    this.#note = ''
    this.#clearTimers()
    const replayedRate = this.#pending.has('setPlaybackRate')
    for (const [func, args] of this.#pending) {
      this.#post({
        event: 'command',
        func,
        args,
        id: 'ytbg',
        channel: 'widget',
      })
    }
    this.#pending.clear()
    if (!replayedRate)
      this.#cmd('setPlaybackRate', this.#opts.playbackRate)
    if (this.#opts.playlistId !== null) {
      this.#cmd('setLoop', true)
      if (this.#opts.autoplay) {
        this.#pickPlaylistStart()
        if (this.#opts.playlistOrder === 'shuffle')
          this.#armShuffle()
      }
    }
    this.#unloadCaptionModules()
    this.#emit()
  }

  #armShuffle(): void {
    this.#shufflePending = true
    if (this.#shuffleTimer !== null)
      clearTimeout(this.#shuffleTimer)
    this.#shuffleTimer = setTimeout(() => this.#doShuffle(), YoutubeBackgroundBridge.SHUFFLE_FALLBACK_MS)
  }

  #doShuffle(): void {
    if (this.#shuffleTimer !== null) {
      clearTimeout(this.#shuffleTimer)
      this.#shuffleTimer = null
    }
    if (!this.#shufflePending)
      return
    this.#shufflePending = false
    this.#cmd('setShuffle', true)
  }

  #pickPlaylistStart(): void {
    const playlistId = this.#opts.playlistId
    if (playlistId === null)
      return
    const info: unknown = this.#info.playlist
    const ids = Array.isArray(info)
      ? info.filter((value): value is string => typeof value === 'string')
      : []
    if (ids.length < 2)
      return
    if (this.#opts.playlistOrder === 'sequential') {
      const stored = this.#opts.playlistCursor?.read(playlistId) ?? 0
      const index = ((Math.trunc(stored) % ids.length) + ids.length) % ids.length
      this.#cmd('playVideoAt', index)
      this.#opts.playlistCursor?.write(playlistId, (index + 1) % ids.length)
      return
    }
    this.#cmd('playVideoAt', Math.floor(Math.random() * ids.length))
  }

  #unloadCaptionModules(): void {
    this.#cmd('unloadModule', 'captions')
    this.#cmd('unloadModule', 'cc')
  }

  #handshakeFailed(reason: string): void {
    this.#note = reason
    if (this.#hsIndex < HANDSHAKES.length - 1) {
      this.#hsIndex += 1
      this.#resumeAt = Number(this.#info.currentTime) || this.#resumeAt
      this.#emit()
      this.#navigate()
    }
    else {
      this.#clearTimers()
      this.#ready = false
      this.#emit()
    }
  }

  #post(message: Record<string, unknown>): void {
    this.#frame.contentWindow?.postMessage(JSON.stringify(message), this.#opts.targetOrigin)
  }

  #cmd(func: string, ...args: unknown[]): void {
    if (!this.#ready) {
      this.#pending.set(func, args)
      return
    }
    this.#post({
      event: 'command',
      func,
      args,
      id: 'ytbg',
      channel: 'widget',
    })
  }

  #handleMessage(event: BridgeMessageEvent): void {
    if (event.source !== this.#frame.contentWindow)
      return
    if (!ORIGIN_ALLOWLIST.includes(event.origin)) {
      this.#note = `ignored a message from ${event.origin}`
      this.#emit()
      return
    }
    const data: unknown = typeof event.data === 'string'
      ? safeParse(event.data)
      : event.data
    if (!isPlayerResponse(data))
      return
    const message = data

    if (event.origin && event.origin !== this.#srcOrigin)
      this.#srcOrigin = event.origin

    switch (message.event) {
      case 'onReady':
        this.#markReady()
        break

      case 'initialDelivery':
      case 'infoDelivery':
      case 'apiInfoDelivery':
        this.#mergeInfo(message.info)
        this.#markReady()
        break

      case 'onStateChange': {
        const state = this.#stateOf(message)
        if (state !== null)
          this.#mergeInfo({ playerState: state })
        break
      }

      case 'onError': {
        const code = typeof message.info === 'number'
          ? String(message.info)
          : String(this.#stateOf(message) ?? 'unknown')
        this.#error = `widget error ${code}`
        this.#note = this.#error
        this.#emit()
        break
      }

      default:
        break
    }
  }

  #stateOf(data: PlayerResponse): number | null {
    const info = data.info
    const candidate = info?.playerState ?? info?.state ?? data.playerState ?? data.state
    return typeof candidate === 'number'
      ? candidate
      : null
  }

  #mergeInfo(info: Record<string, unknown> | undefined): void {
    if (!info || typeof info !== 'object')
      return
    const before = this.#info.playerState
    Object.assign(this.#info, info)
    if ('playerState' in info)
      this.#intent = null
    if ('playerState' in info && info.playerState !== before)
      this.#onState(Number(info.playerState))
    this.#emit()
  }

  #onState(next: number): void {
    if (next === YT_STATE.PLAYING) {
      this.#unloadCaptionModules()
      this.#doShuffle()
    }
    if (next === YT_STATE.ENDED && this.#opts.loopMode === 'js') {
      if (this.#opts.playlistId !== null) {
        this.#navigate()
        return
      }
      if (this.#ready) {
        this.seekTo(0)
        this.play()
      }
      else {
        this.#navigate()
      }
    }
  }

  #clearTimers(): void {
    for (const ping of this.#pings)
      clearTimeout(ping)
    this.#pings = []
    if (this.#deadline) {
      clearTimeout(this.#deadline)
      this.#deadline = null
    }
    if (this.#shuffleTimer !== null) {
      clearTimeout(this.#shuffleTimer)
      this.#shuffleTimer = null
    }
  }

  #emit(): void { this.#opts.onEvent(this.snapshot) }
}
