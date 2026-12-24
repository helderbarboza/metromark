/**
 * Settings section layout. `variant=legend` headings and their descriptions
 * stay on the plain background and keep the same horizontal inset as the rows.
 */
export const settingsSetClass
  = 'min-w-0 [&>legend]:float-left [&>legend]:w-full [&>legend]:wrap-break-word [&>legend+*]:clear-both gap-0! *:px-3 [&>*:first-child]:border-t-0 [&>legend]:mb-0 [&>legend]:py-2.5 **:data-[slot=field-description]:text-(--foreground)/70'

/**
 * Labeled settings group (`variant=label`). The group legend, its description
 * and its rows share the muted surface and hairlines.
 */
export const settingsGroupSetClass
  = `${settingsSetClass} divide-y divide-(--border) bg-muted/30 [&>legend]:border-b-0 *:data-[slot=field-description]:border-b-0 *:data-[slot=radio-group]:py-2.5`

/**
 * Muted settings row. Each `Field.Field` owns its surface and the hairline
 * that separates it from the row above.
 */
export const settingsRowClass = 'bg-muted/30 border-t border-(--border) px-3 py-2.5'
