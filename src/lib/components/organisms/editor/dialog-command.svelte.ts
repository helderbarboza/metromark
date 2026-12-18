import type { Command } from '$lib/types'
import { getT } from '$lib/locale'

/** Split an intro string around its `<>` marker; dialogs bold the middle part. */
export function splitIntro(intro: string): string[] {
  return intro.split('<>')
}

/**
 * The appearance a create dialog picked explicitly: a custom color wins over
 * the swatch index, and nothing is sent when no color was picked (the caller
 * may suggest one instead).
 */
export function pickedColor(
  colorPicked: boolean,
  colorIndex: number,
  customColor: string,
): { colorIndex?: number, color?: string } {
  if (!colorPicked)
    return {}
  if (customColor)
    return { color: customColor }
  return { colorIndex }
}

export function createDialogCommand(
  getCommand: () => (command: Command) => Promise<boolean>,
  getClose: () => () => void,
) {
  const state = $state({ busy: false, error: '' })

  function fail(failure: unknown): void {
    state.error = failure instanceof Error
? failure.message
: getT().dialogs.somethingWrong()
  }

  async function run(task: () => Promise<void>): Promise<void> {
    state.busy = true
    state.error = ''
    try {
      await task()
    }
    catch (failure) {
      fail(failure)
    }
    finally {
      state.busy = false
    }
  }

  async function execute(command: Command, close: boolean, trackBusy: boolean): Promise<void> {
    if (trackBusy)
      state.busy = true
    state.error = ''
    try {
      const ok = await getCommand()(command)
      if (ok && close) {
        getClose()()
      }
      else if (!ok) {
        state.error = getT().dialogs.operationCouldNotComplete()
      }
    }
    catch (failure) {
      fail(failure)
    }
    finally {
      if (trackBusy)
        state.busy = false
    }
  }

  async function send(command: Command): Promise<void> {
    await execute(command, true, true)
  }

  async function save(command: Command): Promise<void> {
    await execute(command, false, false)
  }

  return { state, send, save, run }
}
