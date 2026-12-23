<script lang='ts'>
  import type { IconName } from '$lib/icons'
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import * as Field from '$lib/components/ui/field'
  import { cn } from '$lib/utils.js'

  interface BaseProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> {
    icon: IconName
    helpText?: string
    helpTextLive?: boolean
    controlId: string
    wideControl?: boolean
    children: Snippet
  }

  type Props = BaseProps & (
    | { title: string, label?: never }
    | { label: string, title?: never }
  )

  const {
    helpText,
    helpTextLive = false,
    icon,
    title,
    label,
    controlId,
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
      flex min-h-16 min-w-0 flex-wrap items-center justify-between gap-4 rounded-sm
      bg-muted/25 px-4 py-3
    `,
    className,
  )}
  {...rest}
>
  <div class='flex min-w-0 flex-1 items-center gap-3.5 text-(--foreground)'>
    <Icon name={icon} size={20} />
    <div class='min-w-0 flex-1'>
      {#if label}
        <Field.Label for={controlId} id={`${controlId}-title`} class='block text-sm/5'>
          {label}
        </Field.Label>
      {:else if title}
        <Field.Title id={`${controlId}-title`} class='block text-sm/5'>
          {title}
        </Field.Title>
      {/if}
      {#if helpText}
        <Field.Description
          id={`${controlId}-help`}
          aria-live={helpTextLive ? 'polite' : undefined}
          class='mt-0.5 text-[13px]/4 text-(--muted-foreground) last:mt-0.5'
        >
          {helpText}
        </Field.Description>
      {/if}
    </div>
  </div>
  <div
    class={cn(
      'inline-flex min-w-0 items-center justify-end gap-2',
      wideControl && 'basis-full justify-start',
    )}
  >
    {@render children()}
  </div>
</Field.Field>
