<script lang="ts">
  import Play from '@lucide/svelte/icons/play'
  import { t } from '../lib/i18n.svelte.ts'
  import { loadFile } from '../lib/sync.svelte.ts'
  import type { PhotoItem } from '../lib/view.ts'

  let { photo, full = false }: { photo: PhotoItem; full?: boolean } = $props()

  let url = $state<string | null>(null)
  let missing = $state(false)
  const video = $derived(photo.mime.startsWith('video/'))
  const id = $derived(photo.id)

  $effect(() => {
    let gone = false
    let created: string | undefined
    missing = false
    loadFile(id).then(
      (blob) => {
        if (gone) return
        url = created = URL.createObjectURL(blob)
      },
      () => (missing = true),
    )
    return () => {
      gone = true
      if (created) URL.revokeObjectURL(created)
    }
  })
</script>

{#if missing}
  <span class="missing">{t('photoMissing')}</span>
{:else if url && video}
  <!-- svelte-ignore a11y_media_has_caption -->
  <video src={full ? url : `${url}#t=0.1`} controls={full} playsinline muted={!full} preload="metadata" class={{ full }}></video>
  {#if !full}<span class="play"><Play fill="currentColor" /></span>{/if}
{:else if url}
  <img src={url} alt={photo.caption || t('photo')} class={{ full }} />
{/if}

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
    place-items: center;
    height: 100%;
    padding: 16px;
    color: var(--ink-soft);
    background: var(--panel);
    font-size: 0.875rem;
    text-align: center;
  }
</style>
