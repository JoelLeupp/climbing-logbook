<script lang="ts">
  import CloudAlert from '@lucide/svelte/icons/cloud-alert'
  import CloudCheck from '@lucide/svelte/icons/cloud-check'
  import CloudOff from '@lucide/svelte/icons/cloud-off'
  import RefreshCw from '@lucide/svelte/icons/refresh-cw'
  import { t, tn } from '../lib/i18n.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { syncStatus } from '../lib/sync.svelte.ts'

  const state = $derived(session.account?.expired ? 'expired' : syncStatus.state)
  const text = $derived.by(() => {
    if (state === 'expired') return t('syncExpired')
    if (state === 'error') return t('syncError')
    if (state === 'offline') return store.pending ? tn('waiting', store.pending) : t('syncOffline')
    if (state === 'syncing') return t('syncing')
    return t('synced')
  })
</script>

{#if session.account}
  <a href={state === 'expired' ? '#/login' : '#/settings'} class={{ bad: state === 'expired' || state === 'error' }}>
    {#if state === 'offline'}<CloudOff size={18} />
    {:else if state === 'syncing'}<RefreshCw size={18} />
    {:else if state === 'idle'}<CloudCheck size={18} />
    {:else}<CloudAlert size={18} />{/if}
    {text}
  </a>
{/if}

<style>
  a {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 40px;
    color: var(--ink-soft);
    font-size: 0.875rem;
    text-decoration: none;
  }
  .bad {
    color: var(--danger);
    font-weight: 600;
  }
</style>
