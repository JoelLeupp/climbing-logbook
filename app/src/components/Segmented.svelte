<script lang="ts" generics="T extends string">
  let {
    options,
    value = $bindable(),
    label,
    fill = false,
  }: { options: { id: T; label: string }[]; value: T; label: string; fill?: boolean } = $props()
</script>

<div class={['group', { fill }]} role="group" aria-label={label}>
  {#each options as option (option.id)}
    <button type="button" aria-pressed={value === option.id} onclick={() => (value = option.id)}>
      {option.label}
    </button>
  {/each}
</div>

<style>
  .group {
    display: inline-flex;
    max-width: 100%;
    padding: 3px;
    border-radius: var(--radius);
    background: #e2ddd1;
  }
  .fill {
    display: flex;
  }
  button {
    flex: 1 1 auto;
    min-height: 38px;
    padding: 0 14px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink-soft);
    font-size: 0.9375rem;
    font-weight: 550;
    white-space: nowrap;
  }
  button[aria-pressed='true'] {
    background: var(--card);
    color: var(--ink);
    box-shadow: 0 1px 2px rgb(42 46 43 / 0.18);
  }
  @media (max-width: 420px) {
    button {
      padding: 0 10px;
      font-size: 0.875rem;
    }
  }
</style>
