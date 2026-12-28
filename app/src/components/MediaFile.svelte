<script lang="ts">
  import Play from '@lucide/svelte/icons/play'
  import { posterId } from '../lib/db.ts'
  import { t } from '../lib/i18n.svelte.ts'
  import { isVideo } from '../lib/photos.svelte.ts'
  import { loadFile, localFile } from '../lib/sync.svelte.ts'
  import type { PhotoItem } from '../lib/view.ts'

  /** A video is a picture with a play sign until it is shown in full. Only then is it downloaded. */
  let { photo, full = false }: { photo: PhotoItem; full?: boolean } = $props()

  let file = $state.raw<{ url: string; mime: string } | null>(null)
  let missing = $state(false)
  let progress = $state(0)
  const video = $derived(isVideo(photo.mime))
  const id = $derived(photo.id)

  $effect(() => {
    const abort = new AbortController()
    const { signal } = abort
    let created: string | undefined
    file = null
    missing = false
    progress = 0
    const load =
      video && !full
        ? // Videos from early versions have no poster. On the device that added them, their first frame will do.
          loadFile(posterId(id), { signal }).catch(async (error) => (await localFile(id)) ?? Promise.reject(error))
        : loadFile(id, { signal, onprogress: video ? (value) => (progress = value) : undefined })
    load.then(
      (blob) => {
        if (signal.aborted) return
        created = URL.createObjectURL(blob)
        file = { url: created, mime: blob.type }
      },
      () => (missing = !signal.aborted),
    )
    return () => {
      abort.abort()
      if (created) URL.revokeObjectURL(created)
    }
  })
</script>

{#if missing && (full || !video)}
  <span class="missing">{t('photoMissing')}</span>
{:else if file && isVideo(file.mime)}
  <!-- svelte-ignore a11y_media_has_caption -->
  <video src={full ? file.url : `${file.url}#t=0.1`} controls={full} playsinline muted={!full} preload="metadata" class={{ full }}></video>
{:else if file}
  <img src={file.url} alt={photo.caption || t(video ? 'video' : 'photo')} class={{ full }} />
{:else if video && full}
  <span class="missing">
    {t('loadingVideo')}
    <progress aria-label={t('loadingVideo')} value={progress}></progress>
  </span>
{/if}
{#if video && !full}<span class="play"><Play fill="currentColor" /></span>{/if}

<style>
  img,
  video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .full {
    height: auto;
    max-height: 62dvh;
    object-fit: contain;
  }
  .play {
    position: absolute;
    inset: 0;
    margin: auto;
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: rgb(28 27 25 / 0.7);
    color: #fff;
  }
  .missing {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 10px;
    height: 100%;
    padding: 16px;
    color: var(--ink-soft);
    background: var(--panel);
    font-size: 0.875rem;
    text-align: center;
  }
  progress {
    accent-color: var(--moss);
  }
</style>
