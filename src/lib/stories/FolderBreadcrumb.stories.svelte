<script
  module
  lang='ts'
>
  import type { TrailSegment } from '$lib/group-sequence'
  import FolderBreadcrumb from '$lib/components/molecules/FolderBreadcrumb.svelte'
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import { expect, fn, userEvent } from 'storybook/test'

  const navigateFn = fn()

  const segments: TrailSegment[] = [
    {
      id: '__root__',
      title: 'All bookmarks',
      navigable: false,
      options: [],
    },
    {
      id: 'bar',
      title: 'Bookmarks bar',
      navigable: true,
      options: [],
    },
    {
      id: 'work',
      title: 'Work',
      navigable: false,
      options: [],
    },
  ]

  const { Story } = defineMeta({
    title: 'Molecules/FolderBreadcrumb',
    component: FolderBreadcrumb,
    tags: ['autodocs'],
    args: {
      segments,
      currentId: 'work',
      onnavigate: navigateFn,
    },
  })
</script>

<Story
  name='Current crumb is clickable'
  play={async ({ canvas }) => {
    const current = canvas.getByRole('button', { name: 'Work' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await userEvent.click(current)
    await expect(navigateFn).toHaveBeenCalledWith('work')
  }}
/>

<Story
  name='Non-navigable crumb stays inert'
  args={{ currentId: 'bar' }}
  play={async ({ canvas }) => {
    await expect(canvas.queryByRole('button', { name: 'Work' })).not.toBeInTheDocument()
    await expect(canvas.getByText('Work')).toBeInTheDocument()
  }}
/>
