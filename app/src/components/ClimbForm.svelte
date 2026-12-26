<script lang="ts">
  import { GRADES, type Climb } from '@logbook/shared'
  import X from '@lucide/svelte/icons/x'
  import { t } from '../lib/i18n.svelte.ts'
  import { go } from '../lib/router.svelte.ts'
  import { save, store } from '../lib/store.svelte.ts'
  import type { ClimbItem, Place, SectorItem } from '../lib/view.ts'
  import Dialog from './Dialog.svelte'
  import OwnPlace from './OwnPlace.svelte'
  import Rating from './Rating.svelte'
  import Segmented from './Segmented.svelte'

  let { sector, climb, onclose }: { sector: SectorItem; climb?: ClimbItem; onclose: () => void } = $props()

  // svelte-ignore state_referenced_locally
  const start = climb
  // svelte-ignore state_referenced_locally
  let form = $state({
    // A sector is usually all routes or all boulders.
    kind: start?.kind ?? sector.climbs[0]?.kind ?? sector.area.climbs[0]?.kind ?? ('route' as Climb['kind']),
    name: start?.name ?? '',
    grade: start?.grade ?? '',
    rating: start?.rating ?? null,
    description: start?.description ?? '',
    tags: [...(start?.tags ?? [])],
    length: start?.length ?? null,
    bolts: start?.bolts ?? null,
  })
  let position = $state<Place | null>(
    start && start.lat !== null && start.lng !== null ? { lat: start.lat, lng: start.lng } : null,
  )
  let tag = $state('')

  const common = $derived(t('commonTags').split(','))
  const suggestions = $derived(
    [...new Set([...store.view.tags, ...common])].filter((name) => !form.tags.includes(name)).slice(0, 16),
  )

  function addTag(name: string) {
    const clean = name.trim().slice(0, 40)
    if (clean && !form.tags.includes(clean) && form.tags.length < 20) form.tags.push(clean)
    tag = ''
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    addTag(tag)
    const route = form.kind === 'route'
    const data: Climb = {
      ...form,
      sectorId: sector.id,
      grade: form.grade || null,
      length: route ? form.length : null,
      bolts: route ? form.bolts : null,
      lat: position?.lat ?? null,
      lng: position?.lng ?? null,
    }
    const id = await save('climb', data, start?.id)
    onclose()
    if (!start) go(`/climb/${id}`)
  }
</script>

<Dialog title={start ? t('editClimb') : t('newClimb')} {onclose} wide>
  <form class="stack" onsubmit={submit}>
    <Segmented
      fill
      label={t('kind')}
      options={[
        { id: 'route', label: t('route') },
        { id: 'boulder', label: t('boulder') },
      ]}
      bind:value={form.kind}
    />
    <div class="name-grade">
      <label class="field">
        <span>{t('name')}</span>
        <input class="input" required maxlength="120" pattern=".*\S.*" bind:value={form.name} />
      </label>
      <label class="field">
        <span>{t('grade')}</span>
        <select class="input mono" bind:value={form.grade}>
          <option value="">?</option>
          {#each GRADES as grade (grade)}<option value={grade}>{grade}</option>{/each}
        </select>
      </label>
    </div>
    {#if form.kind === 'route'}
      <div class="pair">
        <label class="field">
          <span>{t('lengthInMetres')}</span>
          <input class="input mono" type="number" inputmode="numeric" min="1" max="5000" bind:value={form.length} />
        </label>
        <label class="field">
          <span>{t('bolts')}</span>
          <input class="input mono" type="number" inputmode="numeric" min="0" max="500" bind:value={form.bolts} />
        </label>
      </div>
    {/if}
    <div class="field">
      <label class="label" for="tag">{t('style')}</label>
      {#if form.tags.length}
        <div class="row wrap">
          {#each form.tags as name, index (name)}
            <button
              type="button"
              class="tag on"
              aria-label={t('removeTag', { name })}
              onclick={() => form.tags.splice(index, 1)}>{name}<X size={14} /></button
            >
          {/each}
        </div>
      {/if}
      <input
        id="tag"
        class="input"
        maxlength="40"
        placeholder={t('addTag')}
        bind:value={tag}
        onkeydown={(event) => {
          if (event.key !== 'Enter' || !tag.trim()) return
          event.preventDefault()
          addTag(tag)
        }}
      />
      <div class="row wrap">
        {#each suggestions as name (name)}
          <button type="button" class="tag" onclick={() => addTag(name)}>{name}</button>
        {/each}
      </div>
    </div>
    <label class="field">
      <span>{t('description')}</span>
      <textarea class="input" maxlength="10000" bind:value={form.description}></textarea>
    </label>
    <div class="field"><span class="label">{t('rating')}</span><Rating editable bind:value={form.rating} /></div>
    <OwnPlace bind:value={position} parent={sector} />
    <button class="button primary">{t('save')}</button>
  </form>
</Dialog>

<style>
  .name-grade {
    display: grid;
    grid-template-columns: 1fr 104px;
    gap: 12px;
  }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 0 14px;
    border: 1px solid var(--line);
    border-radius: 99px;
    background: none;
    font-size: 0.9375rem;
  }
  .tag.on {
    border-color: var(--moss);
    background: var(--moss-tint);
    color: var(--moss);
    font-weight: 550;
  }
</style>
