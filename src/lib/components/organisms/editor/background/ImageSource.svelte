<script lang='ts'>
  import type { ImageBackgroundSettings } from '$lib/config'
  import LL from '$i18n/i18n-svelte'
  import {
    clampDimensions,
    isDataImageUri,
    isMediaKey,
    validateBackgroundUrl,
    validateUploadFile,
  } from '$lib/background-image'
  import Icon from '$lib/components/atoms/Icon.svelte'
  import SettingsRow from '$lib/components/molecules/SettingsRow.svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Field from '$lib/components/ui/field'
  import { Input } from '$lib/components/ui/input'
  import * as ToggleGroup from '$lib/components/ui/toggle-group'
  import { BACKGROUND_DEFAULTS } from '$lib/config'
  import { getT } from '$lib/locale'
  import { deleteBackgroundMedia, saveBackgroundMedia } from '$lib/media-store'

  type ImageSourceTab = 'upload' | 'url'

  interface Props {
    background: ImageBackgroundSettings
    busy: boolean
    onchange: (patch: Partial<ImageBackgroundSettings>) => void
  }

  const { background, busy, onchange }: Props = $props()

  function isStoredMedia(url?: string): boolean {
    return isDataImageUri(url ?? '') || isMediaKey(url ?? '')
  }

  // Mount-time values; the effect below keeps the draft in sync afterwards.
  const initialUrl = () => background.url ?? ''
  const initialSourceTab = (): ImageSourceTab =>
    initialUrl() !== '' && !isStoredMedia(initialUrl())
      ? 'url'
      : 'upload'

  let fileInput = $state<HTMLInputElement | null>(null)
  let sourceTab = $state<ImageSourceTab>(initialSourceTab())
  let urlDraft = $state(isStoredMedia(initialUrl())
    ? ''
    : initialUrl())
  let urlDirty = $state(false)
  let urlError = $state('')
  let checking = $state(false)
  let uploading = $state(false)
  let dragOver = $state(false)
  let dragDepth = 0

  $effect(() => {
    // Never show a multi-megabyte data URI or an opaque media key in the text field.
    if (!urlDirty) {
      urlDraft = isStoredMedia(background.url)
        ? ''
        : (background.url ?? '')
    }
  })

  function loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error(getT().backgroundErrors.undecodable()))
      image.src = src
    })
  }

  /** Draw at (width, height) and re-encode. WebP when the engine supports it, JPEG otherwise. */
  function encodeAt(image: HTMLImageElement, width: number, height: number): Promise<Blob> {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context)
      return Promise.reject(new Error(getT().backgroundErrors.canvasUnavailable()))
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, width, height)
    const webP = (quality: number) =>
      new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
    const jpeg = (quality: number) =>
      new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
    return webP(0.85).then((blob) => {
      if (blob && blob.type === 'image/webp')
        return blob
      return jpeg(0.88).then((fallback) => {
        if (!fallback)
          throw new Error(getT().backgroundErrors.imageEncodeFailed())
        return fallback
      })
    })
  }

  /** SVG passes through untouched; large rasters are downscaled and re-encoded. */
  async function encodeForStorage(file: File, image: HTMLImageElement): Promise<Blob> {
    if (file.type === 'image/svg+xml')
      return file
    const MAX_STORED_BYTES = 24 * 1024 * 1024
    const clamped = clampDimensions(image.naturalWidth, image.naturalHeight)
    if (!clamped.scaled && file.size <= MAX_STORED_BYTES)
      return file
    for (const step of [1, 0.75, 0.5]) {
      const blob = await encodeAt(
        image,
        Math.max(1, Math.round(clamped.width * step)),
        Math.max(1, Math.round(clamped.height * step)),
      )
      if (blob.size <= MAX_STORED_BYTES)
        return blob
    }
    throw new Error(getT().backgroundErrors.imageStillTooLarge())
  }

  async function uploadFile(file: File) {
    urlError = ''
    uploading = true
    try {
      validateUploadFile(file)
      const probeUrl = URL.createObjectURL(file)
      let image: HTMLImageElement
      try {
        image = await loadImageElement(probeUrl)
      }
      finally {
        URL.revokeObjectURL(probeUrl)
      }
      if (image.naturalWidth === 0 || image.naturalHeight === 0)
        throw new Error(getT().backgroundErrors.undecodable())
      const blob = await encodeForStorage(file, image)
      const key = await saveBackgroundMedia(blob)
      onchange({ url: key })
      urlDirty = false
    }
    catch (error) {
      urlError = error instanceof Error
        ? error.message
        : getT().backgroundErrors.imageCouldNotBeUsed()
    }
    finally {
      uploading = false
    }
  }

  async function handleUpload(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget
    const file = input.files?.[0]
    // Reset so picking the same file twice still fires `change`.
    input.value = ''
    if (!file)
      return
    await uploadFile(file)
  }

  function handleDragEnter(event: DragEvent) {
    if (busy || uploading)
      return
    event.preventDefault()
    dragDepth += 1
    dragOver = true
  }

  function handleDragOver(event: DragEvent) {
    // Required so the browser allows a drop.
    if (busy || uploading)
      return
    event.preventDefault()
  }

  function handleDragLeave(event: DragEvent) {
    event.preventDefault()
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0)
      dragOver = false
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    dragDepth = 0
    dragOver = false
    if (busy || uploading)
      return
    const file = event.dataTransfer?.files?.[0]
    if (file)
      void uploadFile(file)
  }

  /** Confirm a remote address decodes as an image before persisting it. */
  function preflightImage(url: string, timeoutMs = 10000): Promise<void> {
    return new Promise((resolve, reject) => {
      const probe = new Image()
      const timer = setTimeout(() => {
        probe.onload = null
        probe.onerror = null
        reject(new Error('timeout'))
      }, timeoutMs)
      probe.onload = () => {
        clearTimeout(timer)
        resolve()
      }
      probe.onerror = () => {
        clearTimeout(timer)
        reject(new Error('load'))
      }
      probe.referrerPolicy = 'no-referrer'
      probe.src = url
    })
  }

  async function commitUrl() {
    urlError = ''
    let validated: string
    try {
      validated = validateBackgroundUrl(urlDraft)
    }
    catch (error) {
      urlError = error instanceof Error
        ? error.message
        : getT().backgroundErrors.addressNotValid()
      return
    }
    if (validated === (background.url ?? '')) {
      urlDirty = false
      return
    }
    if (validated !== '' && !isDataImageUri(validated)) {
      checking = true
      try {
        await preflightImage(validated)
      }
      catch {
        urlError = getT().backgroundErrors.imageDidNotLoad()
        checking = false
        return
      }
      checking = false
    }
    onchange({ url: validated })
    urlDirty = false
  }

  function removeImage() {
    const current = background.url ?? ''
    onchange(BACKGROUND_DEFAULTS.image)
    urlDraft = ''
    urlDirty = false
    urlError = ''
    if (isMediaKey(current)) {
      // Orphaned blobs are reclaimed by the startup sweep, so a failure here is safe to ignore.
      deleteBackgroundMedia(current).catch(() => {})
    }
  }
</script>

<div class='px-4 py-3'>
  <ToggleGroup.Root
    type='single'
    id='image-source'
    aria-label={$LL.settings.imageSource()}
    value={sourceTab}
    class='w-full'
    disabled={busy || uploading}
    onValueChange={(next) => {
      if (next === 'upload' || next === 'url')
        sourceTab = next
    }}
  >
    <ToggleGroup.Item value='upload' class='grow'>{$LL.settings.upload()}</ToggleGroup.Item>
    <ToggleGroup.Item value='url' class='grow'>{$LL.settings.fromUrl()}</ToggleGroup.Item>
  </ToggleGroup.Root>

  {#if sourceTab === 'upload'}
    <p
      class='
        mt-4 mb-2 text-[0.5rem] font-semibold tracking-widest text-(--muted-foreground)
      '
    >
      {$LL.settings.imageFile()}
    </p>
    <button
      id='image-upload'
      type='button'
      class='
        flex w-full flex-col items-center justify-center gap-1.5 rounded-md border
        border-dashed border-(--border) px-4 py-6 text-center text-(--foreground)
        transition-colors
        hover:border-(--muted-foreground) hover:bg-(--muted)/30
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring
        disabled:cursor-not-allowed disabled:opacity-50
        {dragOver ? 'border-(--primary) bg-(--muted)/40' : ''}
      '
      disabled={busy || uploading}
      aria-describedby='image-upload-help'
      onclick={() => fileInput?.click()}
      ondragenter={handleDragEnter}
      ondragover={handleDragOver}
      ondragleave={handleDragLeave}
      ondrop={handleDrop}
    >
      <Icon name='imageAdd' size={32} class='text-(--muted-foreground)' />
      <span class='text-sm font-semibold'>
        {uploading
          ? $LL.settings.reading()
          : $LL.settings.clickToBrowse()}
      </span>
      <span id='image-upload-help' class='text-xs text-(--muted-foreground)'>
        {$LL.settings.imageUploadHelp()}
      </span>
    </button>
    <input
      bind:this={fileInput}
      id='image-upload-input'
      name='image-upload'
      type='file'
      accept='image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
      class='hidden'
      tabindex='-1'
      aria-hidden='true'
      onchange={handleUpload}
    />
  {:else}
    <Field.Field class='mt-4 gap-2'>
      <Field.Label
        for='image-url'
        class='
          block text-[0.5rem] font-semibold tracking-widest text-(--muted-foreground)
        '
      >
        {$LL.settings.imageUrl()}
      </Field.Label>
      <div class='flex items-center gap-2'>
        <Input
          id='image-url'
          type='text'
          inputmode='url'
          placeholder={isStoredMedia(background.url)
            ? $LL.settings.uploadedImageInUse()
            : $LL.settings.imageUrlPlaceholder()}
          class='min-w-0 flex-1 text-sm'
          value={urlDraft}
          disabled={busy || uploading}
          aria-invalid={urlError !== ''
            ? 'true'
            : undefined}
          aria-describedby={urlError !== ''
            ? 'image-url-help image-url-error'
            : 'image-url-help'}
          oninput={(event) => {
            urlDraft = event.currentTarget.value
            urlDirty = true
            urlError = ''
          }}
          onkeydown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void commitUrl()
            }
          }}
        />
        <Button
          variant='default'
          size='sm'
          class='h-9 px-4'
          disabled={busy || uploading || checking}
          onclick={() => void commitUrl()}
        >
          {checking
            ? $LL.settings.checking()
            : $LL.settings.apply()}
        </Button>
      </div>
      <Field.Description id='image-url-help' class='text-xs text-(--muted-foreground)'>
        {$LL.settings.imageAddressHelp()}
      </Field.Description>
    </Field.Field>
  {/if}
</div>

{#if urlError !== ''}
  <Field.Error
    id='image-url-error'
    class='border-t border-(--border) px-4 py-2 text-xs text-(--destructive)'
  >
    {urlError}
  </Field.Error>
{/if}

{#if (background.url ?? '') !== ''}
  <SettingsRow
    title={$LL.settings.removeImage()}
    helpText={$LL.settings.removeImageHelp()}
    controlId='image-remove'
    disabled={busy || uploading}
  >
    <Button
      id='image-remove'
      variant='secondary'
      size='sm'
      disabled={busy || uploading}
      onclick={removeImage}
    >
      {$LL.settings.removeImage()}
    </Button>
  </SettingsRow>
{/if}
