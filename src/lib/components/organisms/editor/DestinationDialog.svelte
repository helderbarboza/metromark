<script lang='ts'>
  import type { DialogSpec } from '$lib/components/organisms/editor/dialog-spec'
  import type { BookmarkNode, Command } from '$lib/types'
  import LL from '$i18n/i18n-svelte'
  import DialogError from '$lib/components/molecules/DialogError.svelte'
  import DialogFormFooter from '$lib/components/molecules/DialogFormFooter.svelte'
  import FolderSelect from '$lib/components/molecules/FolderSelect.svelte'
  import {
    createDialogCommand,
    splitIntro,
  } from '$lib/components/organisms/editor/dialog-command.svelte'
  import { destinationGroups } from '$lib/components/organisms/editor/dialog-spec'
  import { requireSnapshot } from '$lib/snapshot-context'
  import { onMount } from 'svelte'

  const {
    spec,
    node,
    oncommand,
    onclose,
  }: {
    spec: DialogSpec
    node?: BookmarkNode
    oncommand: (command: Command) => Promise<boolean>
    onclose: () => void
  } = $props()

  const readSnapshot = requireSnapshot()
  const snapshot = $derived(readSnapshot())

  const { state: command, send } = createDialogCommand(() => oncommand, () => onclose)

  const moveIntro = $derived(splitIntro($LL.dialogs.moveIntro()))
  let parentId = $state('')

  const folders = $derived(destinationGroups(snapshot, node))

  onMount(() => {
    parentId = spec.parentId ?? node?.parentId ?? folders[0]?.id ?? ''
  })

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (command.busy)
      return
    if (node)
      return send({ type: 'node.move', id: node.id, parentId })
  }
</script>

<form onsubmit={submit}>
  <p class='mb-6.5 text-xs/relaxed text-(--muted-foreground)'>
    {moveIntro[0]}<strong class='text-(--foreground)'>{node?.title}</strong>{moveIntro[1]}
  </p>
  <FolderSelect
    folders={folders}
    bind:value={parentId}
    label={$LL.dialogs.folder()}
    initialFocus={true}
  />
  <DialogError error={command.error} />
  <DialogFormFooter busy={command.busy} disabled={!parentId} oncancel={onclose}>
    {$LL.dialogs.moveHere()}
  </DialogFormFooter>
</form>
