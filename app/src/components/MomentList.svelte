<script lang="ts">
  import { localTime } from '../lib/day.ts'
  import type { Moment } from '../lib/journey.ts'
  import GradeBadge from './GradeBadge.svelte'
  import StatusIcon from './StatusIcon.svelte'

  let { moments }: { moments: Moment[] } = $props()
  const timed = $derived(moments.some(({ time }) => time !== null))
</script>

<ul>
  {#each moments as { climb, log, time } (log.id)}
    <li>
      <a href="#/climb/{climb.id}">
        {#if timed}<span class="mono small soft time">{time === null ? '' : localTime(time)}</span>{/if}
        <GradeBadge grade={climb.grade} />
        <span class="name">{climb.name}</span>
        <StatusIcon status={log.status} />
      </a>
    </li>
  {/each}
</ul>

<style>
  li + li {
    border-top: 1px solid var(--hairline);
  }
  a {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    text-decoration: none;
  }
  .time {
    min-width: 5ch;
  }
  .name {
    flex: 1;
    min-width: 0;
    font-weight: 550;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
