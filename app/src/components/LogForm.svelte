<script lang="ts">
  import { LOG_STATUSES, type LogStatus } from '@logbook/shared'
  import Minus from '@lucide/svelte/icons/minus'
  import Plus from '@lucide/svelte/icons/plus'
  import { localTime, timeOf } from '../lib/day.ts'
  import { t } from '../lib/i18n.svelte.ts'
  import { today } from '../lib/ui.svelte.ts'
  import type { ClimbItem, LogItem } from '../lib/view.ts'
  import { logClimb } from '../lib/log.svelte.ts'
  import { remove, save, store } from '../lib/store.svelte.ts'
  import Confirm from './Confirm.svelte'
  import Dialog from './Dialog.svelte'
  import Gallery from './Gallery.svelte'
  import Segmented from './Segmented.svelte'

  /** Logs a redpoint or a project session, or edits an entry. */
  let {
    climb,
    log,
    status = 'redpoint',
    onclose,
  }: { climb: ClimbItem; log?: LogItem; status?: LogStatus; onclose: () => void } = $props()

  // svelte-ignore state_referenced_locally
  const start = log
  // svelte-ignore state_referenced_locally
  const startTime = start ? timeOf(start) : null
  const shownTime = startTime === null ? '' : localTime(startTime)
  // svelte-ignore state_referenced_locally
  let form = $state({
    status: start?.status ?? status,
    attempts: start ? (start.attempts ?? 1) : status === 'redpoint' && !climb.mine ? 2 : 1,
    date: start?.date ?? today(),
    time: shownTime,
    notes: start?.notes ?? '',
  })
  let deleting = $state(false)
  const counted = $derived(form.status === 'redpoint' || form.status === 'project')

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    const attempts = form.status === 'flash' ? 1 : counted ? form.attempts : null
    const moved = start && (form.time !== shownTime || form.date !== start.date)
    const time = moved ? form.time || null : start?.time
    const data = { ...form, time, attempts, climbId: climb.id }
    if (start) await save('log', data, start.id)
    else await logClimb(climb, data)
    onclose()
  }
</script>

<Dialog title={start ? t('editLog') : t(form.status)} {onclose}>
  <form class="stack" onsubmit={submit}>
    {#if start}
      <Segmented
        fill
        label={t('result')}
        options={LOG_STATUSES.map((id) => ({ id, label: t(id) }))}
        bind:value={form.status}
      />
    {/if}
    {#if counted}
      <div class="field">
        <label class="label" for="attempts">{t('attempts')}</label>
        <div class="row">
          <button
            type="button"
            class="button icon"
            aria-label={t('fewer')}
            disabled={form.attempts <= 1}
            onclick={() => form.attempts--}><Minus /></button
          >
          <input
            id="attempts"
            class="input mono count"
            type="number"
            inputmode="numeric"
            required
            min="1"
            max="9999"
            bind:value={form.attempts}
          />
          <button type="button" class="button icon" aria-label={t('more')} onclick={() => form.attempts++}
            ><Plus /></button
          >
        </div>
      </div>
    {/if}
    <div class={{ pair: start }}>
      <label class="field">
        <span>{t('date')}</span>
        <input class="input mono" type="date" required bind:value={form.date} />
      </label>
      {#if start}
        <label class="field">
          <span>{t('time')}</span>
          <input class="input mono" type="time" bind:value={form.time} />
        </label>
      {/if}
    </div>
    <label class="field">
      <span>{t('notes')}</span>
      <textarea class="input" maxlength="10000" bind:value={form.notes}></textarea>
    </label>
    {#if start}
      <div class="field">
        <span class="label">{t('photos')}</span>
        <Gallery parentType="log" parentId={start.id} photos={store.view.photos.get(start.id) ?? []} />
      </div>
    {/if}
    <button class="button primary">{t('save')}</button>
    {#if start}
      <button type="button" class="button danger" onclick={() => (deleting = true)}>{t('deleteLog')}</button>
    {/if}
  </form>
</Dialog>

{#if deleting && start}
  <Confirm
    title={t('deleteLog')}
    text={t('deleteLogText')}
    action={t('delete')}
    onclose={() => (deleting = false)}
    onconfirm={() => {
      onclose()
      void remove(start.id)
    }}
  />
{/if}

<style>
  .count {
    width: 92px;
    text-align: center;
    font-size: 1.25rem;
    font-weight: 600;
  }
</style>
