<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import AchievementIcon from '../components/AchievementIcon.svelte'
  import AchievementRow from '../components/AchievementRow.svelte'
  import { LADDER_STYLES, SOLID, nextGoals, type Badge, type Step } from '../lib/achievements.ts'
  import { achievementsIn, textOf, titleOf } from '../lib/achievements.svelte.ts'
  import { formatDay, t } from '../lib/i18n.svelte.ts'
  import { store } from '../lib/store.svelte.ts'

  const all = $derived(achievementsIn(store.view))
  const goals = $derived(nextGoals(all, 4))
  const badges = $derived(
    all
      .filter((item): item is Badge => item.type === 'badge')
      .sort((a, b) => Number(!a.earned) - Number(!b.earned)),
  )
  const steps = $derived(all.filter((item): item is Step => item.type === 'step'))
  /** Routes stay out of the way of somebody who only boulders, and the other way round. */
  const kinds = $derived.by(() => {
    const used = (['route', 'boulder'] as const).filter((kind) =>
      steps.some((step) => step.kind === kind && step.have > 0),
    )
    return used.length ? used : (['route', 'boulder'] as const)
  })
  /** What is reached and the next step. A wall of far away grades would not motivate anyone. */
  const ladder = (kind: Step['kind'], style: Step['style']) => {
    const row = steps.filter((step) => step.kind === kind && step.style === style)
    const next = row.findIndex((step) => !step.earned)
    return next < 0 ? row : row.slice(0, next + 1)
  }
</script>

<div class="page stack">
  <a class="soft small back" href="#/logbook"><ChevronLeft size={18} />{t('logbook')}</a>
  <div>
    <h1>{t('achievements')}</h1>
    <p class="soft">{all.some((item) => item.earned) ? t('achievementsText') : t('noAchievements')}</p>
  </div>

  {#if goals.length}
    <section class="card stack">
      <h2>{t('nextGoals')}</h2>
      <ul class="rows">
        {#each goals as item (item.id)}<AchievementRow {item} />{/each}
      </ul>
    </section>
  {/if}

  <div class="kinds">
    {#each kinds as kind (kind)}
      <section class="card stack">
        <h2>{t(kind === 'route' ? 'routes' : 'boulders')}</h2>
        {#each LADDER_STYLES as style (style)}
          {const row = $derived(ladder(kind, style))}
          {const last = $derived(row.at(-1)!)}
          <div class="ladder">
            <h3 class="small">{t(`ladder_${style}`, { n: SOLID })}</h3>
            <ul>
              {#each row as item (item.id)}
                <li>
                  {#if item.climb && item.earned}
                    {const label = $derived(`${titleOf(item)}, ${t('reached', { date: formatDay(item.earned) })}, ${item.climb.name}`)}
                    <a href="#/climb/{item.climb.id}" aria-label={label} title={label}><AchievementIcon {item} /></a>
                  {:else}
                    <AchievementIcon {item} />
                  {/if}
                </li>
              {/each}
            </ul>
            <p class="soft small">
              {#if last.earned}{t('ladderAll')}{:else}{t('nextGoals')}: {textOf(last)}{#if last.need > 1}
                  <span class="mono">({last.have}/{last.need})</span>{/if}{/if}
            </p>
          </div>
        {/each}
      </section>
    {/each}
  </div>

  <section class="card stack">
    <h2>{t('specials')}</h2>
    <ul class="rows">
      {#each badges as item (item.id)}<AchievementRow {item} />{/each}
    </ul>
  </section>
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
  .rows,
  .kinds {
    display: grid;
    gap: 18px;
    align-items: start;
  }
  .kinds {
    gap: 16px;
  }
  @media (min-width: 860px) {
    .rows,
    .kinds {
      grid-template-columns: 1fr 1fr;
    }
  }
  .ladder {
    display: grid;
    gap: 8px;
  }
  .ladder + .ladder {
    padding-top: 14px;
    border-top: 1px solid var(--hairline);
  }
  .ladder ul {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .ladder a {
    display: block;
    border-radius: 50%;
    text-decoration: none;
  }
</style>
