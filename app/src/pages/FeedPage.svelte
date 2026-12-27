<script lang="ts">
  import HandFist from '@lucide/svelte/icons/hand-fist'
  import Trophy from '@lucide/svelte/icons/trophy'
  import GradeBadge from '../components/GradeBadge.svelte'
  import MediaFile from '../components/MediaFile.svelte'
  import StatusIcon from '../components/StatusIcon.svelte'
  import { highlights } from '../lib/achievements.ts'
  import { achievementsIn, titleOf } from '../lib/achievements.svelte.ts'
  import { toggleCheer } from '../lib/cheer.ts'
  import { outingsOf, photosOf, type Outing } from '../lib/feed.ts'
  import { formatDay, t, tn } from '../lib/i18n.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import type { LogItem } from '../lib/view.ts'

  const PAGE = 20
  let shown = $state(PAGE)

  const alone = $derived((session.group?.members.length ?? 1) < 2)
  const outings = $derived(outingsOf(store.view))
  const people = $derived([...new Set(outings.map((outing) => outing.userId))])
  const achievements = $derived(new Map(people.map((id) => [id, achievementsIn(store.view, id)])))

  const isMine = (item: { createdBy: string }) => item.createdBy === session.userId
  const nameOf = (id: string) => (id === session.userId ? t('you') : (session.nameOf(id) ?? '?'))
  /** Reached on that day in that area. */
  const reached = (outing: Outing) =>
    highlights(
      (achievements.get(outing.userId) ?? []).filter(
        (item) => item.earned === outing.date && item.climb?.area === outing.area,
      ),
    )
  const cheerNames = (log: LogItem) => [...new Set(log.cheers.map((cheer) => nameOf(cheer.createdBy)))].join(', ')
</script>

<div class="page stack">
  <h1>{t('feed')}</h1>
  {#if alone}
    <div class="note stack">
      <p>{t('feedAlone')}</p>
      <div><a class="button" href="#/settings">{t('toInvite')}</a></div>
    </div>
  {:else if !outings.length}
    <p class="soft">{t('feedEmpty')}</p>
  {/if}

  {#each outings.slice(0, shown) as outing (outing.id)}
    {const photos = $derived(
      outing.entries.flatMap((entry) =>
        photosOf(store.view, entry).map((photo) => ({ photo, climb: entry.climb })),
      ),
    )}
    {const trophies = $derived(reached(outing))}
    <article class="card" aria-label="{nameOf(outing.userId)}, {outing.area.name}, {formatDay(outing.date)}">
      <header>
        <h2>{nameOf(outing.userId)}</h2>
        <p class="soft small">
          <a href="#/area/{outing.area.id}">{outing.area.name}</a>, {formatDay(outing.date)}
        </p>
      </header>
      {#if trophies.length}
        <p class="trophies small">
          <Trophy size={16} /><span>{trophies.map(titleOf).join(', ')}</span>
        </p>
      {/if}
      {#if photos.length}
        <ul class="photos">
          {#each photos as { photo, climb } (photo.id)}
            <li><a href="#/climb/{climb.id}"><MediaFile {photo} /></a></li>
          {/each}
        </ul>
      {/if}
      <ul class="entries">
        {#each outing.entries as { climb, log } (log.id)}
          <li>
            <a href="#/climb/{climb.id}">
              <GradeBadge grade={climb.grade} />
              <span class="grow">
                <span class="name">{climb.name}</span>
                <span class="soft small status">
                  <StatusIcon status={log.status} size={15} />
                  {t(log.status)}{log.attempts && log.attempts > 1 ? `, ${tn('attemptsCount', log.attempts)}` : ''}
                </span>
                {#if log.notes}<span class="small prose">{log.notes}</span>{/if}
                {#if log.cheers.length}
                  <span class="soft small">{t('cheersFrom', { names: cheerNames(log) })}</span>
                {/if}
              </span>
            </a>
            {#if !isMine(log)}
              <button
                type="button"
                class="button icon"
                aria-pressed={log.cheers.some(isMine)}
                aria-label={t('cheer', { name: nameOf(log.createdBy), climb: climb.name })}
                onclick={() => toggleCheer(log)}><HandFist size={22} /></button
              >
            {/if}
          </li>
        {/each}
      </ul>
    </article>
  {/each}
  {#if outings.length > shown}
    <button type="button" class="button" onclick={() => (shown += PAGE)}>{t('showMore')}</button>
  {/if}
</div>

<style>
  .page {
    width: 100%;
    max-width: 680px;
  }
  .note {
    gap: 10px;
  }
  article {
    display: grid;
    gap: 12px;
    min-width: 0;
  }
  header a {
    text-underline-offset: 3px;
  }
  .trophies {
    display: flex;
    gap: 8px;
    padding: 8px 12px;
    border-radius: var(--radius);
    background: var(--moss-tint);
    color: var(--moss-dark);
    font-weight: 600;
  }
  .trophies :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .photos {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .photos li {
    flex: 1 0 200px;
    max-width: 100%;
    height: 200px;
    border-radius: var(--radius);
    background: var(--panel);
    overflow: hidden;
  }
  .photos a {
    position: relative;
    display: block;
    height: 100%;
  }
  .entries li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
  }
  .entries li + li {
    border-top: 1px solid var(--hairline);
  }
  .entries a {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 44px;
    text-decoration: none;
  }
  .grow > span {
    display: block;
  }
  .name {
    font-weight: 550;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .grow > .status {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .button[aria-pressed='true'] {
    border-color: var(--clay);
    background: var(--clay);
    color: var(--bg);
  }
</style>
