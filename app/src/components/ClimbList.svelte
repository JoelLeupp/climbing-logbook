<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts'
  import type { ClimbItem } from '../lib/view.ts'
  import GradeBadge from './GradeBadge.svelte'
  import StatusIcon from './StatusIcon.svelte'

  let { climbs, context = 'none' }: { climbs: ClimbItem[]; context?: 'none' | 'sector' | 'full' } = $props()
</script>

<ul>
  {#each climbs as climb (climb.id)}
    <li>
      <a href="#/climb/{climb.id}">
        <GradeBadge grade={climb.grade} />
        <span class="grow">
          <span class="name">{climb.name}</span>
          <span class="soft small meta">
            {#if context === 'full'}{climb.area.name}, {climb.sector.name}
            {:else if context === 'sector'}{climb.sector.name}
            {:else}{t(climb.kind)}{climb.tags.length ? `, ${climb.tags.join(', ')}` : ''}{/if}
          </span>
        </span>
        {#if climb.mine}<StatusIcon status={climb.mine} />{/if}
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
    gap: 12px;
    min-height: 60px;
    padding: 8px 6px;
    border-radius: var(--radius-s);
    text-decoration: none;
  }
  a:hover {
    background: var(--panel);
  }
  .name,
  .meta {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name {
    font-weight: 550;
    line-height: 1.3;
  }
</style>
