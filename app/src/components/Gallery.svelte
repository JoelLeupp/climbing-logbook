<script lang="ts">
  import Camera from '@lucide/svelte/icons/camera'
  import ImagePlus from '@lucide/svelte/icons/image-plus'
  import Video from '@lucide/svelte/icons/video'
  import type { Photo } from '@logbook/shared'
  import { t } from '../lib/i18n.svelte.ts'
  import { PhotoError, addPhoto, isVideo, jobs } from '../lib/photos.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { remove, save, store } from '../lib/store.svelte.ts'
  import { toasts } from '../lib/ui.svelte.ts'
  import type { PhotoItem } from '../lib/view.ts'
  import Confirm from './Confirm.svelte'
  import Dialog from './Dialog.svelte'
  import MediaFile from './MediaFile.svelte'

  let {
    parentType,
    parentId,
    photos,
  }: { parentType: Photo['parentType']; parentId: string; photos: PhotoItem[] } = $props()

  let input: HTMLInputElement
  let camera: HTMLInputElement
  let videoCamera: HTMLInputElement
  let busy = $state(0)
  let dragging = $state(false)
  let openId = $state<string | null>(null)
  let deleting = $state(false)
  let caption = $state('')

  const open = $derived(photos.find((photo) => photo.id === openId))
  const openVideo = $derived(!!open && isVideo(open.mime))
  const shrinking = $derived(jobs.list.filter((job) => job.parentId === parentId))
  /** Photos of somebody else's ascent are theirs. */
  const editable = $derived.by(() => {
    if (!open || open.parentType !== 'log') return true
    const logs = store.view.climbs.flatMap((climb) => climb.logs)
    return logs.find((log) => log.id === open.parentId)?.createdBy === session.userId
  })

  const REASONS = {
    unsupported: 'photoUnsupported',
    photo_too_large: 'photoTooLarge',
    video_too_large: 'videoTooLarge',
  } as const

  async function add(files: Iterable<File>) {
    for (const file of files) {
      busy++
      try {
        await addPhoto(file, parentType, parentId)
      } catch (error) {
        const text = t(error instanceof PhotoError ? REASONS[error.reason] : 'saveFailed')
        toasts.show({ text, error: true })
      } finally {
        busy--
      }
    }
  }

  function addChosen(event: Event & { currentTarget: HTMLInputElement }) {
    void add([...(event.currentTarget.files ?? [])])
    event.currentTarget.value = ''
  }

  function saveCaption() {
    if (!open || open.caption === caption.trim()) return
    const { parentType, parentId, mime } = open
    void save('photo', { parentType, parentId, mime, caption: caption.trim() }, open.id)
  }

  function close() {
    if (editable) saveCaption()
    openId = null
  }
</script>

<section
  class={['gallery', { dragging }]}
  aria-label={t('photos')}
  ondragover={(event) => {
    event.preventDefault()
    dragging = true
  }}
  ondragleave={() => (dragging = false)}
  ondrop={(event) => {
    event.preventDefault()
    dragging = false
    if (event.dataTransfer) void add(event.dataTransfer.files)
  }}
>
  {#each shrinking as job (job.id)}
    <div class="job">
      <strong>{t('shrinkingVideo')}</strong>
      <progress aria-label={t('shrinkingVideo')} value={job.progress}></progress>
      <span class="small">{t('shrinkingVideoHint')}</span>
      <button type="button" class="button" onclick={job.cancel}>{t('cancel')}</button>
    </div>
  {/each}
  {#each photos as photo (photo.id)}
    <button
      type="button"
      class="item"
      aria-label={photo.caption || t(isVideo(photo.mime) ? 'openVideo' : 'openPhoto')}
      onclick={() => {
        openId = photo.id
        caption = photo.caption
      }}
    >
      <MediaFile {photo} />
      {#if photo.caption}<span class="caption">{photo.caption}</span>{/if}
    </button>
  {/each}
  <div class={['adds', { wide: photos.length + shrinking.length === 0 }]}>
    <button type="button" class="add camera" disabled={busy > 0} onclick={() => camera.click()}>
      <Camera />
      <span>{t('takePhoto')}</span>
    </button>
    <button type="button" class="add camera" disabled={busy > 0} onclick={() => videoCamera.click()}>
      <Video />
      <span>{t('recordVideo')}</span>
    </button>
    <button type="button" class="add" disabled={busy > 0} onclick={() => input.click()}>
      <ImagePlus />
      <span>{busy ? t('addingPhotos') : t('addPhotos')}</span>
    </button>
  </div>
  <!-- Android's file picker has no camera. Only an input with "capture" and exactly "image/*" or "video/*" opens it. -->
  <input bind:this={camera} type="file" accept="image/*" capture="environment" hidden onchange={addChosen} />
  <input bind:this={videoCamera} type="file" accept="video/*" capture="environment" hidden onchange={addChosen} />
  <input
    bind:this={input}
    type="file"
    accept="image/*,video/*"
    multiple
    hidden
    onchange={addChosen}
  />
</section>

{#if open}
  <Dialog title={open.caption || t(openVideo ? 'video' : 'photo')} onclose={close} wide>
    <div class="stack">
      <div class="full"><MediaFile photo={open} full /></div>
      <p class="soft small">
        {session.nameOf(open.createdBy) ?? t('you')}
      </p>
      {#if editable}
        <label class="field">
          <span>{t('caption')}</span>
          <input class="input" maxlength="200" bind:value={caption} onchange={saveCaption} />
        </label>
        <button type="button" class="button danger" onclick={() => (deleting = true)}
          >{t(openVideo ? 'deleteVideo' : 'deletePhoto')}</button>
      {/if}
    </div>
  </Dialog>
  {#if deleting}
    <Confirm
      title={t(openVideo ? 'deleteVideo' : 'deletePhoto')}
      text={t(openVideo ? 'deleteVideoText' : 'deletePhotoText')}
      action={t('delete')}
      onclose={() => (deleting = false)}
      onconfirm={() => {
        const id = open.id
        openId = null
        void remove(id)
      }}
    />
  {/if}
{/if}

<style>
  .gallery {
    display: flex;
    gap: 10px;
    margin: 0 calc(-1 * var(--gutter));
    padding: 2px var(--gutter);
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .gallery > * {
    flex: none;
    height: 190px;
    border-radius: var(--radius-l);
    overflow: hidden;
  }
  .item {
    position: relative;
    width: 250px;
    padding: 0;
    border: 0;
    background: var(--panel);
  }
  .caption {
    position: absolute;
    left: 10px;
    bottom: 10px;
    max-width: calc(100% - 20px);
    padding: 3px 9px;
    border-radius: var(--radius-s);
    background: rgb(28 27 25 / 0.78);
    color: #fff;
    font-size: 0.8125rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .job {
    display: grid;
    align-content: center;
    gap: 8px;
    width: 250px;
    padding: 14px;
    background: var(--panel);
  }
  .job progress {
    width: 100%;
    accent-color: var(--moss);
  }
  .adds {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 180px;
    border-radius: 0;
    overflow: visible;
  }
  .adds.wide {
    flex-direction: row;
    width: 100%;
    height: auto;
    min-height: 84px;
  }
  .add {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 6px 12px;
    border: 1.5px dashed var(--line);
    border-radius: var(--radius-l);
    background: none;
    color: var(--ink-soft);
    font-size: 0.875rem;
    line-height: 1.25;
    text-align: left;
  }
  .add :global(svg) {
    flex: none;
  }
  .wide .add {
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    padding: 10px 4px;
    border-radius: var(--radius);
    font-size: 0.8125rem;
    text-align: center;
    overflow-wrap: anywhere;
  }
  /* Computers have no camera to take along: there the button would only open the file picker again. */
  @media not (pointer: coarse) {
    .camera {
      display: none;
    }
  }
  .add:hover,
  .dragging .add {
    border-color: var(--moss);
    background: var(--moss-tint);
    color: var(--moss);
  }
  .full {
    display: grid;
    min-height: 160px;
    border-radius: var(--radius);
    background: var(--tier-7);
    overflow: hidden;
  }
</style>
