<script lang="ts">
  import { GRADE_TIERS, gradeTier, isSend } from '@logbook/shared'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import AchievementRow from '../components/AchievementRow.svelte'
  import ClimbList from '../components/ClimbList.svelte'
  import GradeBadge from '../components/GradeBadge.svelte'
  import Segmented from '../components/Segmented.svelte'
  import StatusIcon from '../components/StatusIcon.svelte'
  import { highlights, nextGoals } from '../lib/achievements.ts'
  import { achievementsIn } from '../lib/achievements.svelte.ts'
  import { formatDay, t, tn } from '../lib/i18n.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { byNewest, statsOf, type ClimbItem, type LogItem } from '../lib/view.ts'
  import { isOn } from '../lib/journey.ts'
  import { yearsOf } from '../lib/year.ts'

  const PAGE = 30
  let kind = $state<'all' | 'route' | 'boulder'>('all')
  let filter = $state<'all' | 'sends' | 'flash'>('all')
  let shown = $state(PAGE)

  const climbs = $derived(store.view.climbs.filter((climb) => kind === 'all' || climb.kind === kind))
  const stats = $derived(statsOf(climbs, session.userId))
  const flashes = $derived(stats.sent.filter(({ log }) => log.status === 'flash').length)
  const tiers = $derived(
    GRADE_TIERS.map((band) => {
      const sent = stats.sent.filter(({ climb }) => gradeTier(climb.grade) === band.tier)
      return { ...band, total: sent.length, flashed: sent.filter(({ log }) => log.status === 'flash').length }
    }),
  )
  const achievements = $derived(achievementsIn(store.view))
  const latest = $derived(
    highlights(achievements)
      .sort((a, b) => b.earned!.localeCompare(a.earned!))
      .slice(0, 2),
  )
  const goals = $derived(nextGoals(achievements, 2))
  const year = $derived(yearsOf(store.view, session.userId)[0])
  const most = $derived(Math.max(1, ...tiers.map((tier) => tier.total)))

  const entries = $derived(
    climbs
      .flatMap((climb) => climb.logs.map((log) => ({ climb, log })))
      .filter(({ log }) => log.createdBy === session.userId && log.status !== 'todo')
      .filter(({ log }) => filter === 'all' || (filter === 'flash' ? log.status === 'flash' : isSend(log.status)))
      .sort((a, b) => byNewest(a.log, b.log)),
  )
  const days = $derived.by(() => {
    const result: { date: string; entries: { climb: ClimbItem; log: LogItem }[] }[] = []
    for (const entry of entries.slice(0, shown)) {
      const last = result.at(-1)
      if (last?.date === entry.log.date) last.entries.push(entry)
      else result.push({ date: entry.log.date, entries: [entry] })
    }
    return result
  })
  const empty = $derived(!stats.sent.length && !stats.projects.length && !stats.todos.length)
</script>

{#snippet best(label: string, entry: { climb: ClimbItem; log: LogItem })}
  <a class="best" href="#/climb/{entry.climb.id}">
    <GradeBadge grade={entry.climb.grade} large />
    <span class="grow">
      <span class="soft small">{label}</span>
      <span class="name">{entry.climb.name}</span>
      <span class="soft small">{entry.climb.area.name}, {formatDay(entry.log.date)}</span>
    </span>
  </a>
{/snippet}

{#snippet link(href: string, name: string, text: string)}
  <a class="card more" {href}>
    <span class="grow">
      <span class="name">{name}</span>
      <span class="soft small text">{text}</span>
    </span>
    <ChevronRight />
  </a>
{/snippet}

<div class="page stack">
  <div class="row spread wrap">
    <h1>{t('logbook')}</h1>
    <Segmented
      label={t('kind')}
      options={[
        { id: 'all', label: t('all') },
        { id: 'route', label: t('routes') },
        { id: 'boulder', label: t('boulders') },
      ]}
      bind:value={kind}
    />
  </div>

  {#if empty}
    <div class="card stack">
      <h2>{t('emptyLogbook')}</h2>
      <p class="soft">{t('emptyLogbookText')}</p>
      <div><a class="button primary" href="#/">{t('toAreas')}</a></div>
    </div>
  {:else}
    <p class="summary">
      <span><strong class="mono">{stats.sent.length}</strong> {t('sent')}</span>
      <span><strong class="mono">{flashes}</strong> {t('flashed')}</span>
      <span><strong class="mono">{stats.days}</strong> {t('daysOut')}</span>
    </p>
    <div class="grid">
      <div class="stack">
        <section class="card stack" aria-labelledby="by-grade">
          <div class="row spread wrap">
            <h2 id="by-grade">{t('sendsByGrade')}</h2>
            <span class="legend small soft"><i></i>{t('flash')}<i class="light"></i>{t('redpoint')}</span>
          </div>
          <ul class="bars">
            {#each tiers.toReversed() as tier (tier.tier)}
              <li
                style:--tier="var(--tier-{tier.tier})"
                aria-label="{tier.from}–{tier.to}: {tier.total} {t('sent')}, {tier.flashed} {t('flashed')}"
              >
                <span class="mono small">{tier.from}–{tier.to}</span>
                <span class="track">
                  {#if tier.flashed}<span class="bar" style:width="{(tier.flashed / most) * 100}%"></span>{/if}
                  {#if tier.total > tier.flashed}
                    <span class="bar light" style:width="{((tier.total - tier.flashed) / most) * 100}%"></span>
                  {/if}
                </span>
                <span class="mono small count">{tier.total}</span>
              </li>
            {/each}
          </ul>
        </section>
        {#if latest.length || goals.length}
          <section class="card stack">
            <div class="row spread">
              <h2>{t('achievements')}</h2>
              <a class="link small all" href="#/achievements">{t('all')}</a>
            </div>
            <ul class="stack rows">
              {#each [...latest, ...goals] as item (item.id)}<AchievementRow {item} />{/each}
            </ul>
          </section>
        {/if}
        {#if year}
          {@render link(`#/year/${year}`, t('yearInReview', { year }), t('yearText'))}
          {@render link(`#/replay/${year}`, t('replayYear'), t('replayText'))}
        {/if}
        {@render link('#/trace', t('traces'), t('traceText'))}
      </div>
      <div class="stack">
        {#if stats.hardestFlash || stats.hardestRedpoint}
          <section class="card stack">
            <h2>{t('hardestSends')}</h2>
            {#if stats.hardestFlash}{@render best(t('flash'), stats.hardestFlash)}{/if}
            {#if stats.hardestRedpoint}{@render best(t('redpoint'), stats.hardestRedpoint)}{/if}
          </section>
        {/if}
        {#if stats.projects.length}
          <section class="card">
            <h2>{t('openProjects')}</h2>
            <ul class="projects">
              {#each stats.projects as { climb, attempts } (climb.id)}
                <li>
                  <a href="#/climb/{climb.id}">
                    <GradeBadge grade={climb.grade} />
                    <span class="grow">
                      <span class="name">{climb.name}</span>
                      <span class="soft small">{climb.area.name}, {climb.sector.name}</span>
                    </span>
                    <span class="small attempts">{tn('attemptsCount', attempts)}</span>
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        {#if stats.todos.length}
          <section class="card">
            <h2>{t('todoList')}</h2>
            <ClimbList climbs={stats.todos} context="full" />
          </section>
        {/if}
      </div>
    </div>

    <section class="stack">
      <div class="row spread wrap">
        <h2>{t('diary')}</h2>
        <Segmented
          label={t('filter')}
          options={[
            { id: 'all', label: t('all') },
            { id: 'sends', label: t('sends') },
            { id: 'flash', label: t('flashes') },
          ]}
          bind:value={filter}
        />
      </div>
      {#each days as day (day.date)}
        <div class="day">
          <h3 class="mono small">
            {formatDay(day.date)}
            {#each store.view.traces.filter((trace) => isOn(trace, day.date)) as trace (trace.id)}
              <a class="link trace" href="#/trace/{trace.id}">{t('trace')}</a>
            {/each}
          </h3>
          <ul>
            {#each day.entries as { climb, log } (log.id)}
              <li>
                <a href="#/climb/{climb.id}">
                  <GradeBadge grade={climb.grade} />
                  <span class="grow">
                    <span class="name">{climb.name}</span>
                    <span class="soft small"
                      >{climb.area.name}, {climb.sector.name}{log.notes ? `. ${log.notes}` : ''}</span
                    >
                  </span>
                  <StatusIcon status={log.status} />
                </a>
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <p class="soft">{t('noEntries')}</p>
      {/each}
      {#if entries.length > shown}
        <button type="button" class="button" onclick={() => (shown += PAGE)}>{t('showMore')}</button>
      {/if}
    </section>
  {/if}
</div>

<style>
  .page {
    width: 100%;
    gap: 20px;
  }
  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 28px;
  }
  .summary strong {
    font-size: 1.5rem;
  }
  .grid {
    display: grid;
    gap: 16px;
    align-items: start;
  }
  @media (min-width: 860px) {
    .grid {
      grid-template-columns: 1fr 1fr;
    }
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .legend i {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: var(--ink-soft);
  }
  .legend i.light {
    margin-left: 8px;
    opacity: 0.5;
  }
  .bars {
    display: grid;
    gap: 10px;
  }
  .bars li {
    display: grid;
    grid-template-columns: 76px 1fr 32px;
    align-items: center;
    gap: 8px;
  }
  .track {
    display: flex;
    gap: 2px;
    height: 18px;
    border-radius: 4px;
    background: var(--panel);
    overflow: hidden;
  }
  .bar {
    background: var(--tier);
  }
  .bar.light {
    opacity: 0.5;
  }
  .count {
    text-align: right;
    font-weight: 600;
  }
  .all {
    display: grid;
    place-items: center;
    min-height: 40px;
    margin: -8px 0;
    padding-left: 16px;
  }
  .rows {
    gap: 14px;
  }
  .more {
    display: flex;
    align-items: center;
    gap: 12px;
    text-decoration: none;
  }
  .more:hover {
    background: var(--panel);
  }
  .best,
  .projects a,
  .day li a {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 60px;
    padding: 8px 6px;
    border-radius: var(--radius-s);
    text-decoration: none;
  }
  .best {
    padding: 0;
    gap: 16px;
  }
  .projects a:hover,
  .day li a:hover {
    background: var(--panel);
  }
  .grow > span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .grow > .text {
    white-space: normal;
  }
  .trace {
    display: inline-block;
    padding: 10px 8px;
    margin: -10px 0;
  }
  .name {
    font-weight: 550;
    line-height: 1.3;
  }
  .attempts {
    color: var(--clay);
    font-weight: 600;
    white-space: nowrap;
  }
  .projects li + li,
  .day li + li {
    border-top: 1px solid var(--hairline);
  }
  .day {
    display: grid;
    gap: 4px 24px;
  }
  .day h3 {
    padding-top: 12px;
    border-top: 1.5px solid var(--line);
    color: var(--ink-soft);
  }
  @media (min-width: 860px) {
    .day {
      grid-template-columns: 130px 1fr;
      border-top: 1.5px solid var(--line);
    }
    .day h3 {
      padding-top: 26px;
      border: 0;
    }
  }
</style>
