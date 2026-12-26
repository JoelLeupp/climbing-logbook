<script lang="ts">
  import type { Achievement } from '../lib/achievements.ts'
  import { textOf, titleOf } from '../lib/achievements.svelte.ts'
  import { formatDay, t } from '../lib/i18n.svelte.ts'
  import AchievementIcon from './AchievementIcon.svelte'

  let { item }: { item: Achievement } = $props()
</script>

<li>
  <AchievementIcon {item} />
  <div class="grow">
    <strong>{titleOf(item)}</strong>
    <p class="soft small">{textOf(item)}</p>
    {#if item.earned}
      <p class="small">
        {formatDay(item.earned)}{#if item.climb}, <a href="#/climb/{item.climb.id}">{item.climb.name}</a>{/if}
      </p>
    {:else if item.have}
      <p class="small progress">
        <span class="track" aria-hidden="true"><span style:width="{(item.have / item.need) * 100}%"></span></span>
        <span class="mono">{item.have}/{item.need}</span>
        <span>{t('toGo', { n: item.need - item.have })}</span>
      </p>
      {#if item.type === 'badge' && item.sector}
        <p class="small"><a href="#/sector/{item.sector.id}">{item.sector.name}</a></p>
      {/if}
    {/if}
  </div>
</li>

<style>
  li {
    display: flex;
    align-items: flex-start;
    gap: 14px;
  }
  strong {
    font-weight: 600;
  }
  a {
    text-underline-offset: 3px;
  }
  .progress {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 4px;
  }
  .track {
    flex: 1;
    max-width: 180px;
    height: 8px;
    border-radius: 4px;
    background: var(--panel);
    overflow: hidden;
  }
  .track span {
    display: block;
    height: 100%;
    background: var(--moss);
  }
</style>
