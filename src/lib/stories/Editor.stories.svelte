<script
  module
  lang='ts'
>
  import EditorFixture from '$lib/stories/EditorFixture.svelte'
  import { defineMeta } from '@storybook/addon-svelte-csf'

  const { Story } = defineMeta({
    title: 'Organisms/Bookmark editor',
    component: EditorFixture,
    tags: ['autodocs'],
    parameters: { layout: 'fullscreen' },
  })
</script>
<Story name='Add bookmark' />
<Story
  name='Edit bookmark'
  args={{ id: 'steam' }}
/>
<Story
  name='Create folder'
  args={{ kind: 'folder' }}
/>
<Story
  name='Customize tile'
  args={{ kind: 'appearance', id: 'steam' }}
/>
<Story
  name='Delete folder confirmation'
  args={{ kind: 'delete', id: 'learning' }}
/>
<Story
  name='Move bookmark'
  args={{ kind: 'move', id: 'steam' }}
/>
<Story
  name='Rename folder'
  args={{ kind: 'rename', id: 'learning' }}
/>
<Story
  name='Copy website address'
  args={{ kind: 'copy', id: 'steam' }}
/>
<Story
  name='Settings drawer'
  args={{ kind: 'settings' }}
/>
<Story
  name='Narrow settings drawer'
  args={{ kind: 'settings', width: '360px' }}
/>
