<script lang="ts">
  import MapPin from '@lucide/svelte/icons/map-pin'
  import { t } from '../lib/i18n.svelte.ts'
  import { placeOf, type AreaItem, type Place, type SectorItem } from '../lib/view.ts'
  import PlaceField from './PlaceField.svelte'

  /** An optional position. Without one, the parent's position is used. */
  let { value = $bindable(), parent }: { value: Place | null; parent: AreaItem | SectorItem } = $props()
  // svelte-ignore state_referenced_locally
  let open = $state(value !== null)
</script>

<div class="field">
  <span class="label">{t('position')}</span>
  {#if open}
    <PlaceField
      bind:value
      context={[{ ...placeOf(parent), id: parent.id, label: parent.name, small: true, dim: value !== null }]}
    />
    <button
      type="button"
      class="button"
      onclick={() => {
        value = null
        open = false
      }}>{t('removePosition')}</button
    >
  {:else}
    <p class="soft small">{t('positionInherited', { name: parent.name })}</p>
    <button type="button" class="button" onclick={() => (open = true)}><MapPin size={18} />{t('addPosition')}</button>
  {/if}
</div>
