<script lang="ts">
  import Star from '@lucide/svelte/icons/star'
  import { t } from '../lib/i18n.svelte.ts'

  /** Shows stars. With `editable`, tapping the current value clears it. */
  let { value = $bindable(), editable = false }: { value: number | null; editable?: boolean } = $props()
</script>

{#if editable}
  <div class="row edit" role="group" aria-label={t('rating')}>
    {#each [1, 2, 3, 4, 5] as star (star)}
      <button
        type="button" class={{ on: star <= (value ?? 0) }}
        aria-label={t('starsOf5', { n: star })}
        aria-pressed={star === value}
        onclick={() => (value = value === star ? null : star)}><Star /></button
      >
    {/each}
  </div>
{:else if value}
  <span class="show" role="img" aria-label={t('starsOf5', { n: value })}>
    {#each [1, 2, 3, 4, 5] as star (star)}
      <span class={{ on: star <= value }}><Star size={15} /></span>
    {/each}
  </span>
{/if}

<style>
  .show {
    display: inline-flex;
    gap: 1px;
  }
  .show span {
    display: flex;
    color: var(--line);
  }
  .edit {
    gap: 0;
  }
  button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    background: none;
    color: var(--line);
  }
  .show .on,
  .on {
    color: #a98312;
  }
  .on :global(svg) {
    fill: var(--tier-3);
  }
</style>
