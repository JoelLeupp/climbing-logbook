<script lang="ts">
  import { KeepAwake } from '@capacitor-community/keep-awake'
  import Download from '@lucide/svelte/icons/download'
  import Share2 from '@lucide/svelte/icons/share-2'
  import { onMount } from 'svelte'
  import { formatDay, t } from '../lib/i18n.svelte.ts'
  import type { Stop } from '../lib/journey.ts'
  import { canShare, isCancelled, shareFile } from '../lib/platform.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { loadFile } from '../lib/sync.svelte.ts'
  import type { MapLayer } from '../lib/tiles.ts'
  import { remembered, toasts } from '../lib/ui.svelte.ts'
  import { yearOf } from '../lib/year.ts'
  import { filmYear } from '../lib/yearVideo.ts'
  import Dialog from './Dialog.svelte'

  /** Makes the video right away, then shows it with a button to share it. */
  let { year, stops, onclose }: { year: string; stops: Stop[]; onclose: () => void } = $props()

  const sharing = canShare('x.mp4', 'video/mp4')
  let progress = $state(0)
  let video = $state.raw<{ blob: Blob; url: string } | null>(null)
  let failed = $state(false)

  onMount(() => {
    const abort = new AbortController()
    void make(abort.signal)
    return () => {
      abort.abort()
      if (video) URL.revokeObjectURL(video.url)
    }
  })

  async function make(signal: AbortSignal) {
    const review = yearOf(store.view, session.userId, year)
    // Android stops an app soon after the screen goes dark. Not every browser can prevent that.
    await KeepAwake.keepAwake().catch(() => {})
    try {
      const blob = await filmYear(
        stops,
        {
          title: t('yearInReview', { year }),
          name: session.account?.user.name ?? '',
          labels: { days: t('yearDays'), climbs: t('yearClimbs'), areas: t('yearAreas') },
          day: formatDay,
          best: (['hardestRoute', 'hardestBoulder'] as const).flatMap((key) => {
            const best = review[key]
            return best ? [{ grade: best.climb.grade, name: best.climb.name, label: t(key) }] : []
          }),
        },
        remembered<MapLayer['id']>('map-layer', 'topo').value,
        // A photo that is not on this device yet cannot be loaded without signal.
        async ({ photo }) => (photo ? loadFile(photo.id).catch(() => null) : null),
        (value) => (progress = value),
        signal,
      )
      if (!signal.aborted) video = { blob, url: URL.createObjectURL(blob) }
    } catch (error) {
      if (signal.aborted) return
      console.error(error)
      failed = true
    } finally {
      await KeepAwake.allowSleep().catch(() => {})
    }
  }

  async function share() {
    try {
      await shareFile(`climbing-${year}.mp4`, video!.blob)
    } catch (error) {
      if (!isCancelled(error)) toasts.show({ text: t('shareFailed'), error: true })
    }
  }
</script>

<Dialog title={t('makeVideo')} {onclose}>
  <div class="stack">
    {#if failed}
      <p class="note bad">{t('videoFailed')}</p>
    {:else if video}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={video.url} aria-label={t('yearVideo')} controls playsinline autoplay muted loop></video>
      <button type="button" class="button primary" onclick={share}>
        {#if sharing}<Share2 size={18} />{t('shareVideo')}{:else}<Download size={18} />{t('saveVideo')}{/if}
      </button>
    {:else}
      <p>{t('makingVideo')}</p>
      <progress aria-label={t('makingVideo')} value={progress}></progress>
      <p class="soft small">{t('keepAppOpen')}</p>
      <button type="button" class="button" onclick={onclose}>{t('cancel')}</button>
    {/if}
    {#if stops.some(({ trace }) => trace)}<p class="soft small">{t('videoWithoutTraces')}</p>{/if}
  </div>
</Dialog>

<style>
  progress {
    width: 100%;
    height: 12px;
    accent-color: var(--moss);
  }
  video {
    display: block;
    max-width: 100%;
    height: min(56dvh, 640px);
    margin: 0 auto;
    aspect-ratio: 9 / 16;
    border-radius: var(--radius);
    background: var(--panel);
  }
</style>
