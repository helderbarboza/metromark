import type { Command, Layout } from '$lib/types'

/**
 * Batches within-folder drag layouts into one cross-group `layout.commit`
 * command. Source and destination callbacks belong to one gesture, so they
 * are collapsed by a short timer. Source removal during a drag is not a
 * deletion.
 *
 * `hold()` stops the timer while a gesture may end in another outcome, such
 * as a drop that creates a group. `release()` resumes it. `reset()` discards.
 */
export class LayoutStager {
  draftLayouts = $state.raw<Record<string, Layout>>({})
  #timer: ReturnType<typeof setTimeout> | undefined
  #held = false
  #execute: (command: Command) => Promise<boolean>

  constructor(execute: (command: Command) => Promise<boolean>) {
    this.#execute = execute
  }

  #schedule = () => {
    if (this.#held)
      return
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => {
      const committed = structuredClone(this.draftLayouts)
      void this.#execute({ type: 'layout.commit', layouts: committed }).finally(
        () => {
          this.draftLayouts = {}
        },
      )
    }, 35)
  }

  stage = (id: string, layout: Layout) => {
    this.draftLayouts = { ...this.draftLayouts, [id]: layout }
    this.#schedule()
  }

  hold = () => {
    this.#held = true
    clearTimeout(this.#timer)
  }

  release = () => {
    this.#held = false
    if (Object.keys(this.draftLayouts).length > 0)
      this.#schedule()
  }

  reset = () => {
    this.#held = false
    clearTimeout(this.#timer)
    this.draftLayouts = {}
  }
}
