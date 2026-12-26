<script lang="ts">
  import type { Area } from '@logbook/shared'
  import { t } from '../lib/i18n.svelte.ts'
  import { go } from '../lib/router.svelte.ts'
  import { save } from '../lib/store.svelte.ts'
  import type { AreaItem, Place } from '../lib/view.ts'
  import Dialog from './Dialog.svelte'
  import PlaceField from './PlaceField.svelte'
  import Rating from './Rating.svelte'

  let { area, place = null, onclose }: { area?: AreaItem; place?: Place | null; onclose: () => void } = $props()

  // svelte-ignore state_referenced_locally
  const start = area
  let form = $state<Omit<Area, 'lat' | 'lng'>>({
    name: start?.name ?? '',
    description: start?.description ?? '',
    approach: start?.approach ?? '',
    notes: start?.notes ?? '',
    rating: start?.rating ?? null,
  })
  // svelte-ignore state_referenced_locally
  let position = $state<Place | null>(start ? { lat: start.lat, lng: start.lng } : place)
  let tried = $state(false)

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    tried = true
    if (!position) return
    const id = await save('area', { ...form, lat: position.lat, lng: position.lng }, start?.id)
    onclose()
    if (!start) go(`/area/${id}`)
  }
</script>

<Dialog title={start ? t('editArea') : t('newArea')} {onclose} wide>
  <form class="stack" onsubmit={submit}>
    <label class="field">
      <span>{t('name')}</span>
      <input class="input" required maxlength="120" pattern=".*\S.*" bind:value={form.name} />
    </label>
    <div class="field">
      <span class="label">{t('position')}</span>
      <PlaceField bind:value={position} />
      {#if tried && !position}<p class="note bad">{t('positionNeeded')}</p>{/if}
    </div>
    <label class="field">
      <span>{t('approach')}</span>
      <textarea class="input" maxlength="10000" bind:value={form.approach}></textarea>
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
    <button class="button primary">{t('save')}</button>
  </form>
</Dialog>
