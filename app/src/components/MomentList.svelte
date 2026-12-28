<script lang="ts">
  import type { Moment } from '../lib/journey.ts'
  import GradeBadge from './GradeBadge.svelte'
  import StatusIcon from './StatusIcon.svelte'

  let { moments }: { moments: Moment[] } = $props()
</script>

<ul>
  {#each moments as { climb, log } (log.id)}
    <li>
      <a href="#/climb/{climb.id}">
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
  .name {
    flex: 1;
    min-width: 0;
    font-weight: 550;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
