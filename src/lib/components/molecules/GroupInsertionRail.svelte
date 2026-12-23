<script lang='ts'>
  import { createDroppable } from '@dnd-kit/svelte'
  import { nestedDropCollisionDetector } from '@snapgridjs/svelte'
  import { untrack } from 'svelte'

  interface Props {
    parentId: string
    index: number
    side?: 'before' | 'after'
  }

  const { parentId, index, side = 'after' }: Props = $props()

  const initial = untrack(() => ({ parentId, index, side }))

  const drop = createDroppable({
    id: `group-insert:${initial.parentId}:${initial.index}`,
    data: { insertionParentId: initial.parentId, insertionIndex: initial.index },
    collisionDetector: nestedDropCollisionDetector,
  })
</script>

<div
  {@attach drop.attach}
  class={initial.side === 'before'
    ? 'absolute inset-y-0 right-[calc(100%+0.85rem)] w-4'
    : 'absolute inset-y-0 left-[calc(100%+0.85rem)] w-4'}
  data-testid='group-insertion-rail'
  data-insertion-side={initial.side}
  data-insertion-parent={initial.parentId}
  data-insertion-index={initial.index}
  data-drop-target={drop.isDropTarget}
  aria-hidden='true'
><div
  class={[
    'absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 transition-colors',
    drop.isDropTarget ? 'bg-(--primary)' : '',
  ]}
>
</div>
</div>
