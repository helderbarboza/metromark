<script lang='ts'>
  // One settings row with a throttled slider. Drafts keep the thumb responsive
  // while the settings command round-trips through the coordinator.

  import type { Snippet } from 'svelte'
  import SettingsRow from '$lib/components/molecules/SettingsRow.svelte'
  import { Slider } from '$lib/components/ui/slider'

  interface Props {
    title: string
    helpText?: string
    controlId: string
    disabled?: boolean
    value: number
    min: number
    max: number
    step: number | number[]
    format?: (value: number) => string
    extra?: Snippet
    onchange: (value: number) => void
  }

  const {
    title,
    helpText,
    controlId,
    disabled = false,
    value,
    min,
    max,
    step,
    format = String,
    extra,
    onchange,
  }: Props = $props()

  const COMMIT_INTERVAL_MS = 125

  // Capture the mount-time value on purpose; the effect below syncs later changes.
  const initialValue = () => value
  let draft = $state(initialValue())
  let dragging = $state(false)
  let pending: number | null = $state(null)
  let lastCommitAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  $effect(() => {
    const current = value
    if (pending !== null) {
      if (current === pending)
        pending = null
      return
    }
    if (dragging)
      return
    draft = current
  })

  $effect(() => () => clearTimeout(timer))

  function commit() {
    clearTimeout(timer)
    timer = undefined
    lastCommitAt = Date.now()
    pending = draft
    onchange(draft)
  }

  function change(next: number) {
    draft = next
    dragging = true
    const elapsed = Date.now() - lastCommitAt
    if (elapsed >= COMMIT_INTERVAL_MS) {
      commit()
      return
    }
    clearTimeout(timer)
    timer = setTimeout(commit, COMMIT_INTERVAL_MS - elapsed)
  }

  function finish() {
    dragging = false
    commit()
  }
</script>

<SettingsRow
  {title}
  {helpText}
  {controlId}
  {disabled}
>
  <span>{format(draft)}</span>
  <Slider
    id={controlId}
    aria-labelledby={`${controlId}-title`}
    aria-describedby={helpText
      ? `${controlId}-help`
      : undefined}
    class='w-32'
    type='single'
    value={draft}
    {min}
    {max}
    {step}
    {disabled}
    onValueChange={change}
    onValueCommit={finish}
  />
  {@render extra?.()}
</SettingsRow>
