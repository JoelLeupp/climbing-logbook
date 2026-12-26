<script lang="ts">
  import Navigation from '@lucide/svelte/icons/navigation'
  import Pencil from '@lucide/svelte/icons/pencil'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import { countClimbs, t, tn } from '../lib/i18n.svelte.ts'
  import { directionsUrl } from '../lib/platform.ts'
  import { go } from '../lib/router.svelte.ts'
  import { remove, undelete } from '../lib/store.svelte.ts'
  import { toasts } from '../lib/ui.svelte.ts'
  import { placeOf, type AreaItem, type ClimbItem, type SectorItem } from '../lib/view.ts'
  import Confirm from './Confirm.svelte'

  /** Directions, edit and delete, the same on every area, sector and climb. */
  let {
    item,
    parent,
    onedit,
  }: { item: AreaItem | SectorItem | ClimbItem; parent: string; onedit: () => void } = $props()

  let deleting = $state(false)
  const climbs = $derived('climbs' in item ? item.climbs : [item])
  const logs = $derived(climbs.reduce((sum, climb) => sum + climb.logs.length, 0))

  async function destroy() {
    const { id, name } = item
    go(parent, { replace: true })
    await remove(id)
    toasts.show({
      text: t('deleted', { name }),
      actions: [{ label: t('undo'), run: () => void undelete(id) }],
    })
  }
</script>

<div class="row">
  <a
    class="button icon"
    href={directionsUrl(placeOf(item), item.name)}
    target="_blank"
    rel="noreferrer"
    aria-label={t('directions')}
    title={t('directions')}><Navigation size={18} /></a
  >
  <button type="button" class="button icon" aria-label={t('edit')} title={t('edit')} onclick={onedit}>
    <Pencil size={18} />
  </button>
  <button type="button" class="button icon" aria-label={t('delete')} title={t('delete')} onclick={() => (deleting = true)}>
    <Trash2 size={18} />
  </button>
</div>

{#if deleting}
  <Confirm
    title={t('deleteNamed', { name: item.name })}
    text={'climbs' in item
      ? t('deleteTreeText', { climbs: countClimbs(climbs), logs: tn('entries', logs) })
      : t('deleteClimbText', { logs: tn('entries', logs) })}
    action={t('delete')}
    onclose={() => (deleting = false)}
    onconfirm={destroy}
  />
{/if}
