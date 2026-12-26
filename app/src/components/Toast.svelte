<script lang="ts">
  import Trophy from '@lucide/svelte/icons/trophy'
  import { toasts } from '../lib/ui.svelte.ts'
</script>

<div class="region" role="status" aria-live="polite">
  {#if toasts.current}
    {#key toasts.current.id}
      <div class={['toast', { error: toasts.current.error }]}>
        <span class={['grow', { mono: toasts.current.mono }]}>{toasts.current.text}
          {#if toasts.current.detail}
            <span class="detail"><Trophy size={16} />{toasts.current.detail}</span>
          {/if}
        </span>
        {#each toasts.current.actions ?? [] as action (action.label)}
          <button
            type="button"
            onclick={() => {
              toasts.dismiss()
              action.run()
            }}>{action.label}</button
          >
        {/each}
      </div>
    {/key}
  {/if}
</div>

<style>
  .region {
    position: fixed;
    z-index: 2000;
    left: 50%;
    bottom: calc(24px + var(--safe-bottom));
    width: min(440px, calc(100vw - 32px));
    transform: translateX(-50%);
  }
  .toast {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 52px;
    padding: 4px 8px 4px 16px;
    border-radius: var(--radius);
    background: var(--ink);
    color: var(--bg);
    box-shadow: 0 8px 28px rgb(28 27 25 / 0.35);
    animation: up 0.22s ease-out;
  }
  .detail {
    display: flex;
    align-items: center;
    gap: 6px;
    color: #f0d27a;
    font-family: var(--sans);
    font-size: 0.9375rem;
  }
  .toast.error {
    background: var(--danger);
  }
  .mono {
    font-weight: 600;
  }
  button {
    min-height: 44px;
    padding: 0 10px;
    border: 0;
    background: none;
    color: #cfe0c2;
    font-weight: 600;
  }
  .error button {
    color: #fff;
  }
  @media (max-width: 859px) {
    .region {
      bottom: calc(76px + var(--safe-bottom));
    }
  }
  @keyframes up {
    from {
      transform: translateY(16px);
      opacity: 0;
    }
  }
</style>
