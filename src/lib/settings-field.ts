/**
 * Muted settings block. The outer `Field.Set` owns the surface and the
 * hairline between rows. Nested sets stay transparent.
 */
export const settingsSetClass
  = 'min-w-0 [&>legend]:float-left [&>legend]:w-full [&>legend]:wrap-break-word [&>legend+*]:clear-both gap-0! divide-y divide-(--border) bg-muted/30 *:px-3 [&>legend]:border-b-0 *:data-[slot=field-description]:border-b-0 [&>legend]:mb-0 [&>legend]:py-2.5 *:data-[slot=radio-group]:py-2.5 **:data-[slot=field-description]:text-(--foreground)/70'

/**
 * Vertical padding for one settings row. Horizontal padding comes from the
 * set, so rows and headings share one edge.
 */
export const settingsRowClass = 'py-2.5'
