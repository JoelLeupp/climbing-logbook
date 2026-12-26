<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Download from '@lucide/svelte/icons/download'
  import Share2 from '@lucide/svelte/icons/share-2'
  import AchievementRow from '../components/AchievementRow.svelte'
  import MediaFile from '../components/MediaFile.svelte'
  import { highlights } from '../lib/achievements.ts'
  import { achievementsIn } from '../lib/achievements.svelte.ts'
  import { t, tn } from '../lib/i18n.svelte.ts'
  import { canShareImages, shareImage } from '../lib/platform.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { loadFile } from '../lib/sync.svelte.ts'
  import { toasts } from '../lib/ui.svelte.ts'
  import { yearOf, yearsOf } from '../lib/year.ts'
  import { PICTURE, drawYear, type YearPicture } from '../lib/yearPicture.ts'

  let { year }: { year: string } = $props()

  const MAX_PHOTOS = 3
  const CHOICES = 24
  const sharing = canShareImages()

  const years = $derived(yearsOf(store.view, session.userId))
  const older = $derived(years.find((other) => other < year))
  const newer = $derived(years.findLast((other) => other > year))
  const review = $derived(yearOf(store.view, session.userId, year))
  const earned = $derived(
    highlights(achievementsIn(store.view).filter((item) => item.earned?.startsWith(`${year}-`))),
  )

  /** Null until the person chooses. Then the best ones are not picked for them any more. */
  let chosen = $state.raw<{ year: string; ids: string[] } | null>(null)
  const photoIds = $derived(
    chosen?.year === year
      ? chosen.ids.filter((id) => review.photos.some((photo) => photo.id === id))
      : review.photos.slice(0, MAX_PHOTOS).map((photo) => photo.id),
  )
  function toggle(id: string) {
    const ids = photoIds.includes(id) ? photoIds.filter((other) => other !== id) : [...photoIds, id]
    chosen = { year, ids: ids.slice(-MAX_PHOTOS) }
  }

  const picture = $derived<Omit<YearPicture, 'photos'>>({
    year,
    title: t('yearInReview', { year: '' }).trim(),
    name: session.account?.user.name ?? '',
    numbers: [
      { value: review.days, label: t('yearDays') },
      { value: review.climbs, label: t('yearClimbs') },
      { value: review.flashes, label: t('yearFlashes') },
      { value: review.areas, label: t('yearAreas') },
    ],
    highlights: [
      ...(['hardestRoute', 'hardestBoulder'] as const).flatMap((key) => {
        const best = review[key]
        return best ? [{ label: t(key), grade: best.climb.grade!, name: best.climb.name }] : []
      }),
      ...(review.favourite
        ? [
            {
              label: `${t('favouriteArea')}, ${tn('dayCount', review.favourite.days)}`,
              name: review.favourite.area.name,
            },
          ]
        : []),
    ],
    tiers: review.tiers,
  })
  const description = $derived(
    [
      t('yearInReview', { year }),
      ...picture.numbers.map(({ value, label }) => `${value} ${label}`),
      ...picture.highlights.map(({ label, grade, name }) => `${label}: ${name}${grade ? ` ${grade}` : ''}`),
    ].join('. '),
  )

  let url = $state<string | null>(null)
  // Ready before the tap, because browsers only open the share sheet right after one.
  let file = $state.raw<Blob | null>(null)

  $effect(() => {
    if (!review.days) return
    const data = picture
    const ids = photoIds
    let outdated = false
    file = null
    void (async () => {
      // A photo that is not on this device yet cannot be loaded without signal.
      const loaded = await Promise.all(ids.map((id) => loadFile(id).catch(() => null)))
      const canvas = document.createElement('canvas')
      await drawYear(canvas, { ...data, photos: loaded.filter((blob) => blob !== null) })
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (outdated || !blob) return
      if (url) URL.revokeObjectURL(url)
      url = URL.createObjectURL(blob)
      file = blob
    })().catch((error: unknown) => {
      console.error(error)
      if (!outdated) toasts.show({ text: t('shareFailed'), error: true })
    })
    return () => (outdated = true)
  })
  $effect(() => () => {
    if (url) URL.revokeObjectURL(url)
  })

  async function share() {
    if (!file) return
    try {
      await shareImage(`climbing-${year}.jpg`, file)
    } catch (error) {
      // Closing the Android share sheet counts as an error there.
      if (!(error instanceof Error && /cancel/i.test(error.message))) {
        toasts.show({ text: t('shareFailed'), error: true })
      }
    }
  }
</script>

<div class="page stack">
  <a class="soft small back" href="#/logbook"><ChevronLeft size={18} />{t('logbook')}</a>
  <div class="row spread">
    <h1>{t('yearInReview', { year })}</h1>
    <div class="row">
      {#if older}
        <a class="button icon" href="#/year/{older}" aria-label={t('previousYear')}><ChevronLeft /></a>
      {/if}
      {#if newer}
        <a class="button icon" href="#/year/{newer}" aria-label={t('nextYear')}><ChevronRight /></a>
      {/if}
    </div>
  </div>

  {#if !review.days}
    <p class="soft">{t('yearEmpty')}</p>
  {:else}
    <div class="columns">
      <div class="stack">
        <div class="picture" style:aspect-ratio="{PICTURE.width} / {PICTURE.height}">
          {#if url}<img src={url} alt={description} />{/if}
        </div>
        <button type="button" class="button primary" disabled={!file} onclick={share}>
          {#if sharing}<Share2 size={18} />{t('shareImage')}{:else}<Download size={18} />{t('saveImage')}{/if}
        </button>
      </div>
      <div class="stack">
        {#if review.photos.length}
          <section class="stack">
            <div>
              <h2>{t('yearPhotos')}</h2>
              <p class="soft small">{t('yearPhotosText')}</p>
            </div>
            <ul class="photos">
              {#each review.photos.slice(0, CHOICES) as photo (photo.id)}
                <li>
                  <button type="button" aria-pressed={photoIds.includes(photo.id)} onclick={() => toggle(photo.id)}>
                    <MediaFile {photo} />
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        {#if earned.length}
          <section class="stack">
            <h2>{t('achievements')}</h2>
            <ul class="stack">
              {#each earned as item (item.id)}<AchievementRow {item} />{/each}
            </ul>
          </section>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .page {
    width: 100%;
    padding-top: 12px;
  }
  .back {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    margin: 0 0 -12px -5px;
    text-decoration: none;
  }
  .columns {
    display: grid;
    gap: 28px;
    align-items: start;
  }
  @media (min-width: 860px) {
    .columns {
      grid-template-columns: minmax(0, 480px) 1fr;
      gap: 40px;
    }
  }
  .picture {
    border: 1px solid var(--hairline);
    border-radius: var(--radius-l);
    background: var(--panel);
    overflow: hidden;
  }
  .picture img {
    display: block;
    width: 100%;
  }
  .photos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 10px;
  }
  .photos button {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: var(--radius);
    background: var(--panel);
    overflow: hidden;
  }
  .photos button[aria-pressed='true'] {
    outline: 4px solid var(--moss);
    outline-offset: 1px;
  }
</style>
