<script lang="ts">
  import type { Sector } from '@logbook/shared'
  import { t } from '../lib/i18n.svelte.ts'
  import { go } from '../lib/router.svelte.ts'
  import { save } from '../lib/store.svelte.ts'
  import type { AreaItem, Place, SectorItem } from '../lib/view.ts'
  import Dialog from './Dialog.svelte'
  import OwnPlace from './OwnPlace.svelte'
  import Rating from './Rating.svelte'

  let { area, sector, onclose }: { area: AreaItem; sector?: SectorItem; onclose: () => void } = $props()

  // svelte-ignore state_referenced_locally
  const start = sector
  let form = $state<Omit<Sector, 'areaId' | 'lat' | 'lng'>>({
    name: start?.name ?? '',
    description: start?.description ?? '',
    notes: start?.notes ?? '',
    rating: start?.rating ?? null,
  })
  let position = $state<Place | null>(
    start && start.lat !== null && start.lng !== null ? { lat: start.lat, lng: start.lng } : null,
  )

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    const data = { ...form, areaId: area.id, lat: position?.lat ?? null, lng: position?.lng ?? null }
    const id = await save('sector', data, start?.id)
    onclose()
    if (!start) go(`/sector/${id}`)
  }
</script>

<Dialog title={start ? t('editSector') : t('newSector')} {onclose} wide>
  <form class="stack" onsubmit={submit}>
    <label class="field">
      <span>{t('name')}</span>
      <input class="input" required maxlength="120" pattern=".*\S.*" bind:value={form.name} />
    </label>
    <label class="field">
      <span>{t('description')}</span>
      <textarea class="input" maxlength="10000" bind:value={form.description}></textarea>
    </label>
    <label class="field">
      <span>{t('notes')}</span>
      <textarea class="input" maxlength="10000" bind:value={form.notes}></textarea>
    </label>
    <div class="field"><span class="label">{t('rating')}</span><Rating editable bind:value={form.rating} /></div>
    <OwnPlace bind:value={position} parent={area} />
    <button class="button primary">{t('save')}</button>
  </form>
</Dialog>
