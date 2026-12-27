<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open'
  import Mountain from '@lucide/svelte/icons/mountain'
  import Settings from '@lucide/svelte/icons/settings'
  import Users from '@lucide/svelte/icons/users'
  import Missing from './components/Missing.svelte'
  import SyncBadge from './components/SyncBadge.svelte'
  import Toast from './components/Toast.svelte'
  import { t } from './lib/i18n.svelte.ts'
  import { router } from './lib/router.svelte.ts'
  import { session } from './lib/session.svelte.ts'
  import { store } from './lib/store.svelte.ts'
  import { viewport } from './lib/ui.svelte.ts'
  import AchievementsPage from './pages/AchievementsPage.svelte'
  import AreaPage from './pages/AreaPage.svelte'
  import AccountPage from './pages/AccountPage.svelte'
  import ClimbPage from './pages/ClimbPage.svelte'
  import FeedPage from './pages/FeedPage.svelte'
  import HomePage from './pages/HomePage.svelte'
  import LogbookPage from './pages/LogbookPage.svelte'
  import ReplayPage from './pages/ReplayPage.svelte'
  import SettingsPage from './pages/SettingsPage.svelte'
  import TracePage from './pages/TracePage.svelte'
  import TracesPage from './pages/TracesPage.svelte'
  import YearPage from './pages/YearPage.svelte'

  const page = $derived(router.parts[0] ?? 'home')
  const id = $derived(router.parts[1] ?? '')
  const area = $derived(store.view.area.get(id))
  const sector = $derived(store.view.sector.get(id))
  const climb = $derived(store.view.climb.get(id))
  const trace = $derived(store.view.traces.find((candidate) => candidate.id === id))

  const tabs = $derived([
    { href: '#/', label: t('areas'), icon: Mountain, active: ['home', 'area', 'sector', 'climb'].includes(page) },
    ...(session.group ? [{ href: '#/feed', label: t('feed'), icon: Users, active: page === 'feed' }] : []),
    {
      href: '#/logbook',
      label: t('logbook'),
      icon: BookOpen,
      active: ['logbook', 'achievements', 'year', 'replay', 'trace'].includes(page),
    },
    { href: '#/settings', label: t('settings'), icon: Settings, active: page === 'settings' },
  ])
</script>

{#if ['login', 'register', 'join'].includes(page) || !session.started}
  <AccountPage mode={page === 'login' ? 'login' : page === 'home' ? 'welcome' : 'register'} code={page === 'join' ? id : ''} />
{:else}
  <div class="shell">
    {#if viewport.wide}
      <header>
        <a class="brand" href="#/"><img src="./icon.svg" alt="" width="30" height="30" />Climbing Logbook</a>
        <nav aria-label={t('navigation')}>
          {#each tabs as tab (tab.href)}
            <a href={tab.href} aria-current={tab.active ? 'page' : undefined}>{tab.label}</a>
          {/each}
        </nav>
        <SyncBadge />
      </header>
    {/if}
    <main>
      {#if store.ready}
        {#if page === 'home'}
          <HomePage />
        {:else if page === 'area' && area}
          {#key id}<AreaPage {area} />{/key}
        {:else if page === 'sector' && sector}
          {#key id}<AreaPage area={sector.area} {sector} />{/key}
        {:else if page === 'climb' && climb}
          {#key id}<ClimbPage {climb} />{/key}
        {:else if page === 'logbook'}
          <LogbookPage />
        {:else if page === 'feed'}
          <FeedPage />
        {:else if page === 'achievements'}
          <AchievementsPage />
        {:else if page === 'year'}
          <YearPage year={id} />
        {:else if page === 'replay'}
          {#key id}<ReplayPage year={id} />{/key}
        {:else if page === 'trace' && !id}
          <TracesPage />
        {:else if page === 'trace' && trace}
          {#key id}<TracePage {trace} />{/key}
        {:else if page === 'settings'}
          <SettingsPage />
        {:else}
          <Missing />
        {/if}
      {/if}
    </main>
    {#if !viewport.wide}
      <nav class="tabs" aria-label={t('navigation')}>
        {#each tabs as tab (tab.href)}
          <a href={tab.href} aria-current={tab.active ? 'page' : undefined}><tab.icon size={22} />{tab.label}</a>
        {/each}
      </nav>
    {/if}
  </div>
{/if}
<Toast />

<style>
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
  }
  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 28px;
    height: calc(60px + var(--safe-top));
    padding: var(--safe-top) 20px 0;
    border-bottom: 1px solid var(--hairline);
    background: var(--card);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 650;
    text-decoration: none;
  }
  .brand img {
    border-radius: 7px;
  }
  header nav {
    display: flex;
    gap: 4px;
    margin-right: auto;
  }
  header nav a {
    display: grid;
    place-items: center;
    min-height: 40px;
    padding: 0 14px;
    border-radius: var(--radius);
    color: var(--ink-soft);
    font-weight: 550;
    text-decoration: none;
  }
  header nav a:hover {
    background: var(--panel);
  }
  header nav a[aria-current] {
    background: var(--moss-tint);
    color: var(--moss);
  }
  .tabs {
    position: sticky;
    bottom: 0;
    z-index: 100;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    padding-bottom: var(--safe-bottom);
    border-top: 1px solid var(--hairline);
    background: var(--card);
  }
  .tabs a {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 2px;
    height: 58px;
    color: var(--ink-soft);
    font-size: 0.75rem;
    font-weight: 550;
    text-decoration: none;
  }
  .tabs a[aria-current] {
    color: var(--moss);
  }
  @media (min-width: 860px) {
    .shell {
      padding-top: 0;
      padding-bottom: var(--safe-bottom);
    }
  }
</style>
