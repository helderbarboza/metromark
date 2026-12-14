import type { Command, Layout } from '$lib/types'

export class LayoutStager {
  draftLayouts = $state.raw<Record<string, Layout>>({})
  #timer: ReturnType<typeof setTimeout> | undefined
  #execute: (command: Command) => Promise<boolean>

  constructor(execute: (command: Command) => Promise<boolean>) {
    this.#execute = execute
  }

  stage = (id: string, layout: Layout) => {
    this.draftLayouts = { ...this.draftLayouts, [id]: layout }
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

  reset = () => {
    clearTimeout(this.#timer)
    this.draftLayouts = {}
  }
}
