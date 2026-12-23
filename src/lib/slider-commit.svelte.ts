import { CommitThrottle } from '$lib/commit-throttle'

interface SliderCommitOptions {
  value: () => number
  onchange: (value: number) => void
  intervalMs?: number
}

const DEFAULT_INTERVAL_MS = 125

/**
 * Keeps a local slider draft while dragging and commits it at most once per
 * interval. The last change always commits.
 */
export function createSliderCommit({
  value,
  onchange,
  intervalMs = DEFAULT_INTERVAL_MS,
}: SliderCommitOptions) {
  let draft = $state(value())
  let dragging = $state(false)
  let pending: number | null = $state(null)

  const throttle = new CommitThrottle(intervalMs, () => {
    pending = draft
    onchange(draft)
  })

  $effect(() => {
    const current = value()
    if (pending !== null) {
      if (current === pending)
        pending = null
      return
    }
    if (dragging)
      return
    draft = current
  })

  $effect(() => () => throttle.cancel())

  function change(next: number) {
    draft = next
    dragging = true
    throttle.request()
  }

  function finish() {
    dragging = false
    throttle.flush()
  }

  return {
    get draft() {
      return draft
    },
    change,
    finish,
  }
}
