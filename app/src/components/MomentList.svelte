<script lang="ts">
  import type { Moment } from '../lib/journey.ts'
  import GradeBadge from './GradeBadge.svelte'
  import StatusIcon from './StatusIcon.svelte'

  /** `numbered` shows the order of the day, with the same numbers as on the map. */
  let { moments, numbered = false }: { moments: Moment[]; numbered?: boolean } = $props()
</script>

<ul>
  {#each moments as { climb, log }, index (log.id)}
    <li>
      <a href="#/climb/{climb.id}">
        {#if numbered}<span class="mono small soft number">{index + 1}</span>{/if}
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
  .number {
    min-width: 2ch;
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
