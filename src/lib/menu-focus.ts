export function focusFirstMenuItem(
  event: Event,
  container: HTMLElement | null | undefined,
): void {
  const item = container?.querySelector<HTMLElement>(
    '[role="menuitem"]:not([aria-disabled="true"])',
  )
  if (!item)
    return
  event.preventDefault()
  item.focus({ preventScroll: true })
}
