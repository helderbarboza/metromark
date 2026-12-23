import { CommitThrottle } from '$lib/commit-throttle'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('commitThrottle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('commits the first request immediately', () => {
    const commit = vi.fn()
    const throttle = new CommitThrottle(125, commit)
    throttle.request()
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it('coalesces rapid requests into one trailing commit', () => {
    const commit = vi.fn()
    const throttle = new CommitThrottle(125, commit)
    throttle.request()
    throttle.request()
    throttle.request()
    expect(commit).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(125)
    expect(commit).toHaveBeenCalledTimes(2)
  })

  it('flushes the pending request immediately', () => {
    const commit = vi.fn()
    const throttle = new CommitThrottle(125, commit)
    throttle.request()
    throttle.request()
    throttle.flush()
    expect(commit).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(125)
    expect(commit).toHaveBeenCalledTimes(2)
  })

  it('cancel drops the pending request', () => {
    const commit = vi.fn()
    const throttle = new CommitThrottle(125, commit)
    throttle.request()
    throttle.request()
    throttle.cancel()
    vi.advanceTimersByTime(125)
    expect(commit).toHaveBeenCalledTimes(1)
  })
})
