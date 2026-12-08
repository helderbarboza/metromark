<script lang='ts'>
  import BaseColorMode from '$lib/components/molecules/BaseColorMode.svelte'

  interface Props {
    auto: boolean
    color?: string
    busy: boolean
    onchange: (auto: boolean, color?: string) => void
  }

  const { auto, color, busy, onchange }: Props = $props()
</script>

<BaseColorMode
  {auto}
  {color}
  {busy}
  idPrefix='background'
  {onchange}
/>
