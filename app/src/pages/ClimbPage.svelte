<script lang="ts">
  import type { LogStatus } from '@logbook/shared'
  import Bookmark from '@lucide/svelte/icons/bookmark'
  import Check from '@lucide/svelte/icons/check'
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Zap from '@lucide/svelte/icons/zap'
  import ClimbForm from '../components/ClimbForm.svelte'
  import Comments from '../components/Comments.svelte'
  import Gallery from '../components/Gallery.svelte'
  import GradeBadge from '../components/GradeBadge.svelte'
  import LogForm from '../components/LogForm.svelte'
  import PageMenu from '../components/PageMenu.svelte'
  import Rating from '../components/Rating.svelte'
  import Segmented from '../components/Segmented.svelte'
  import StatusIcon from '../components/StatusIcon.svelte'
  import { formatDay, t, tn } from '../lib/i18n.svelte.ts'
  import { logClimb } from '../lib/log.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { remove, store } from '../lib/store.svelte.ts'
  import { remembered, today } from '../lib/ui.svelte.ts'
  import { totalAttempts, type ClimbItem } from '../lib/view.ts'

  let { climb }: { climb: ClimbItem } = $props()

  const SHOWN = 5
  const scope = remembered<'group' | 'mine'>('climb-scope', 'group')
  let editing = $state(false)
  let logging = $state<LogStatus | null>(null)
  let openLogId = $state<string | null>(null)
  let showAll = $state(false)

  const shared = $derived((session.group?.members.length ?? 1) > 1)
  const isMine = (item: { createdBy: string }) => item.createdBy === session.userId
  const inScope = (item: { createdBy: string }) => !shared || scope.value === 'group' || isMine(item)

  const mine = $derived(climb.logs.filter(isMine))
  const logs = $derived(climb.logs.filter(inScope))
  const openLog = $derived(mine.find((log) => log.id === openLogId))
  /** By definition a flash is the very first attempt. */
  const canFlash = $derived(mine.every((log) => log.status === 'todo'))
  const todo = $derived(mine.find((log) => log.status === 'todo'))
  const attempts = $derived(totalAttempts(mine))
  const photos = $derived(
    [climb.id, ...climb.logs.map((log) => log.id)]
      .flatMap((id) => store.view.photos.get(id) ?? [])
      .filter(inScope)
      .sort((a, b) => b.createdAt - a.createdAt),
  )
  const facts = $derived(
    [
      climb.length !== null && { value: `${climb.length} m`, label: t('length') },
      climb.bolts !== null && { value: String(climb.bolts), label: t('bolts') },
      attempts > 0 && { value: String(attempts), label: t('myAttempts') },
    ].filter((fact) => fact !== false),
  )

  const flash = () =>
    logClimb(climb, { climbId: climb.id, status: 'flash', attempts: 1, date: today(), notes: '' }, (id) => (openLogId = id))

  function toggleTodo() {
    if (todo) void remove(todo.id)
    else void logClimb(climb, { climbId: climb.id, status: 'todo', attempts: null, date: today(), notes: '' })
  }
</script>

<div class="page">
  <div class="row spread">
    <a class="soft small back" href="#/sector/{climb.sector.id}">
      <ChevronLeft size={18} /><span>{climb.area.name}, {climb.sector.name}</span>
    </a>
    <PageMenu item={climb} parent="/sector/{climb.sector.id}" onedit={() => (editing = true)} />
  </div>

  <div class="columns">
    <div class="stack">
      <div class="row title">
        <h1 class="grow">{climb.name}</h1>
        <GradeBadge grade={climb.grade} large />
      </div>
      <div class="row wrap">
        <span class="soft">{t(climb.kind)}</span>
        <Rating value={climb.rating} />
        {#each climb.tags as tag (tag)}<span class="chip">{tag}</span>{/each}
      </div>
      <Gallery parentType="climb" parentId={climb.id} {photos} />
      {#if climb.description}<p class="prose">{climb.description}</p>{/if}
      {#if facts.length}
        <dl class="facts">
          {#each facts as fact (fact.label)}
            <div><dd class="mono">{fact.value}</dd><dt>{fact.label}</dt></div>
          {/each}
        </dl>
      {/if}
      <div class="actions">
        {#if canFlash}
          <button type="button" class="button primary big" onclick={flash}><Zap size={20} />{t('flash')}</button>
        {/if}
        <button type="button" class={['button clay big', { full: !canFlash }]} onclick={() => (logging = 'redpoint')}>
          <Check size={20} />{climb.mine === 'flash' || climb.mine === 'redpoint' ? t('repeat') : t('redpoint')}
        </button>
        <button type="button" class={['button', { full: !canFlash }]} onclick={() => (logging = 'project')}>
          <RotateCw size={18} />{t('logAttempts')}
        </button>
        {#if canFlash}
          <button type="button" class="button" aria-pressed={!!todo} onclick={toggleTodo}>
            <Bookmark size={18} fill={todo ? 'currentColor' : 'none'} />{todo ? t('onTodo') : t('todo')}
          </button>
        {/if}
      </div>
    </div>

    <div class="stack">
      <div class="row spread wrap">
        <h2>{t('ascents')}</h2>
        {#if shared}
          <Segmented
            label={t('whose')}
            options={[
              { id: 'group', label: t('group') },
              { id: 'mine', label: t('mine') },
            ]}
            bind:value={scope.value}
          />
        {/if}
      </div>
      {#if logs.length}
        <ul class="logs">
          {#each showAll ? logs : logs.slice(0, SHOWN) as log (log.id)}
            {#snippet row()}
              <StatusIcon status={log.status} />
              <span class="grow">
                <span class="line">
                  <strong>{t(log.status)}</strong>
                  {#if shared}<span>{isMine(log) ? t('you') : (session.nameOf(log.createdBy) ?? '')}</span>{/if}
                  {#if log.attempts && log.attempts > 1}
                    <span class="soft small">{tn('attemptsCount', log.attempts)}</span>
                  {/if}
                </span>
                {#if log.notes}<span class="soft small prose notes">{log.notes}</span>{/if}
              </span>
              <span class="mono small soft">{formatDay(log.date)}</span>
            {/snippet}
            <li>
              {#if isMine(log)}
                <button type="button" onclick={() => (openLogId = log.id)}>{@render row()}</button>
              {:else}
                <div>{@render row()}</div>
              {/if}
            </li>
          {/each}
        </ul>
        {#if logs.length > SHOWN}
          <button type="button" class="button quiet" onclick={() => (showAll = !showAll)}>
            {showAll ? t('showLess') : t('showAll', { n: logs.length })}
          </button>
        {/if}
      {:else}
        <p class="soft">{t('noAscents')}</p>
      {/if}
      <Comments {climb} />
    </div>
  </div>
</div>

{#if editing}<ClimbForm {climb} sector={climb.sector} onclose={() => (editing = false)} />{/if}
{#if logging}<LogForm {climb} status={logging} onclose={() => (logging = null)} />{/if}
{#if openLog}<LogForm {climb} log={openLog} onclose={() => (openLogId = null)} />{/if}

<style>
  .page {
    width: 100%;
    padding-top: 12px;
  }
  .columns {
    display: grid;
    gap: 28px;
    margin-top: 4px;
  }
  @media (min-width: 860px) {
    .columns {
      grid-template-columns: 1.25fr 1fr;
      gap: 48px;
    }
    .page :global(.gallery) {
      margin: 0;
      padding: 2px 0;
    }
  }
  .back {
    display: inline-flex;
    align-items: center;
    min-width: 0;
    min-height: 44px;
    margin-left: -5px;
    text-decoration: none;
  }
  .back span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title {
    align-items: flex-start;
    gap: 14px;
  }
  .chip {
    padding: 2px 11px;
    border: 1px solid var(--moss);
    border-radius: 99px;
    background: var(--moss-tint);
    color: var(--moss-dark);
    font-size: 0.875rem;
  }
  .facts {
    display: flex;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--card);
  }
  .facts div {
    flex: 1;
    display: grid;
    padding: 10px 8px;
    text-align: center;
  }
  .facts div + div {
    border-left: 1px solid var(--hairline);
  }
  .facts dd {
    font-size: 1.1rem;
    font-weight: 600;
  }
  .facts dt {
    color: var(--ink-soft);
    font-size: 0.8125rem;
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .big {
    min-height: 58px;
    font-size: 1.1rem;
  }
  .full {
    grid-column: 1 / -1;
  }
  .button[aria-pressed='true'] {
    border-color: var(--moss);
    background: var(--moss-tint);
    color: var(--moss);
  }
  .logs {
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--card);
    overflow: hidden;
  }
  .logs li + li {
    border-top: 1px solid var(--hairline);
  }
  .logs li > * {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 8px 12px;
    border: 0;
    background: none;
    text-align: left;
  }
  .logs button:hover {
    background: var(--panel);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 8px;
  }
  .notes {
    display: block;
  }
</style>
