<script lang='ts'>
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import * as Field from '$lib/components/ui/field'
  import { cn } from '$lib/utils.js'

  interface BaseProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> {
    helpText?: string
    controlId?: string
    disabled?: boolean
    wideControl?: boolean
    children: Snippet
  }

  type Props = BaseProps & (
    | { title: string, label?: never }
    | { label: string, title?: never }
  )

  const {
    title,
    label,
    helpText,
    controlId,
    disabled = false,
    wideControl = false,
    children,
    class: className = '',
    ...rest
  }: Props = $props()
</script>

<Field.Field
  orientation='horizontal'
  class={cn(
    `
      flex min-h-14 min-w-0 flex-wrap items-center justify-between gap-4 border-border
      px-4 py-3 text-foreground
      not-first:border-t
    `,
    disabled && 'text-(--muted-foreground)',
    className,
  )}
  aria-disabled={disabled || undefined}
  {...rest}
>
  <div class='min-w-0 flex-1'>
    {#if label}
      <Field.Label
        for={controlId}
        id={controlId
          ? `${controlId}-title`
          : undefined}
        class='block text-sm/5'
      >
        {label}
      </Field.Label>
    {:else if title}
      <Field.Title
        id={controlId
          ? `${controlId}-title`
          : undefined}
        class='block text-sm/5'
      >
        {title}
      </Field.Title>
    {/if}
    {#if helpText}
      <Field.Description
        id={controlId
          ? `${controlId}-help`
          : undefined}
        class='mt-0.5 text-[13px]/4 text-(--muted-foreground) last:mt-0.5'
      >
        {helpText}
      </Field.Description>
    {/if}
  </div>
  <div
    class={cn(
      'flex min-w-0 items-center gap-2.5',
      wideControl && 'basis-full justify-start',
    )}
  >
    {@render children()}
  </div>
</Field.Field>
