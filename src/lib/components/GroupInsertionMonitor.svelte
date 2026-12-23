<script lang='ts'>
  import { createDragDropMonitor } from '@dnd-kit/svelte'

  interface Props {
    onInsert: (tileId: string, parentId: string, index: number) => void
  }

  const { onInsert }: Props = $props()

  createDragDropMonitor({
    onDragEnd(event) {
      const target = event.operation.target
      const source = event.operation.source
      if (!target || !source)
        return
      const data: unknown = target.data
      if (typeof data !== 'object' || data === null)
        return
      if (!('insertionParentId' in data) || !('insertionIndex' in data))
        return
      const { insertionParentId, insertionIndex } = data
      if (typeof insertionParentId !== 'string' || typeof insertionIndex !== 'number')
        return
      onInsert(String(source.id), insertionParentId, insertionIndex)
    },
  })
</script>
