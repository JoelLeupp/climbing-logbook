<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import Confirm from '../components/Confirm.svelte'
  import Segmented from '../components/Segmented.svelte'
  import SyncBadge from '../components/SyncBadge.svelte'
  import { exportBackup, importBackup } from '../lib/backup.ts'
  import { LANGUAGES, i18n, t, tn } from '../lib/i18n.svelte.ts'
  import { saveFile } from '../lib/platform.ts'
  import { recorder } from '../lib/recorder.svelte.ts'
  import { go } from '../lib/router.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { disconnect, renewInviteCode, syncNow, syncStatus } from '../lib/sync.svelte.ts'
  import { today, toasts } from '../lib/ui.svelte.ts'

  let loggingOut = $state(false)
  let renewing = $state(false)
  let busy = $state(false)
  let input: HTMLInputElement

  const invite = $derived(session.account ? `${session.account.server}/#/join/${session.account.group.inviteCode}` : '')

  async function attempt(work: () => Promise<unknown>, failure: string) {
    busy = true
    try {
      await work()
    } catch (error) {
      // Closing the Android share sheet counts as an error there.
      if (!(error instanceof Error && /cancel/i.test(error.message))) toasts.show({ text: failure, error: true })
    } finally {
      busy = false
    }
  }

  /** A running trace ends with the logout, so it counts as not sent yet. */
  const unsent = $derived(store.pending + (recorder.since ? 1 : 0))

  const backUp = () =>
    attempt(async () => saveFile(`climbing-logbook-${today()}.zip`, await exportBackup()), t('exportFailed'))
  const restore = (file: File) =>
    attempt(async () => toasts.show({ text: tn('imported', await importBackup(file)) }), t('importFailed'))
</script>

<div class="page stack">
  <h1>{t('settings')}</h1>

  <section class="card stack">
    <h2>{t('language')}</h2>
    <div>
      <Segmented
        label={t('language')}
        options={LANGUAGES.map(({ id, name }) => ({ id, label: name }))}
        bind:value={() => i18n.language, (language) => i18n.set(language)}
      />
    </div>
  </section>

  {#if session.account}
    <section class="card stack">
      <h2>{session.account.group.name}</h2>
      <p>{session.account.group.members.map((member) => member.name).join(', ')}</p>
      <div class="field">
        <span class="label">{t('inviteCode')}</span>
        <p class="mono code">{session.account.group.inviteCode}</p>
        <p class="soft small">{t('inviteText')}</p>
      </div>
      <div class="row wrap">
        <button
          type="button"
          class="button"
          onclick={() =>
            attempt(async () => {
              await navigator.clipboard.writeText(invite)
              toasts.show({ text: t('copied') })
            }, t('copyFailed'))}><Copy size={18} />{t('copyInvite')}</button
        >
        <button type="button" class="button quiet" onclick={() => (renewing = true)}>{t('renewInvite')}</button>
      </div>
    </section>

    <section class="card stack">
      <h2>{t('account')}</h2>
      <p>{session.account.user.name}, {session.account.user.email}</p>
      <div class="row wrap">
        <SyncBadge />
        {#if store.pending}<span class="soft small">{tn('waiting', store.pending)}</span>{/if}
      </div>
      {#if store.refused}<p class="note bad">{tn('refused', store.refused)}</p>{/if}
      <div class="row wrap">
        {#if session.account.expired}
          <a class="button primary" href="#/login">{t('login')}</a>
        {:else}
          <button type="button" class="button" disabled={syncStatus.state === 'syncing'} onclick={() => syncNow()}>
            {t('syncNow')}
          </button>
        {/if}
        <button type="button" class="button quiet" onclick={() => (loggingOut = true)}>{t('logout')}</button>
      </div>
    </section>
  {:else}
    <section class="card stack">
      <h2>{t('onlyHere')}</h2>
      <p class="soft">{t('onlyHereText')}</p>
      <div class="row wrap">
        <a class="button primary" href="#/register">{t('createAccount')}</a>
        <a class="button" href="#/login">{t('login')}</a>
      </div>
    </section>
  {/if}

  <section class="card stack">
    <h2>{t('backup')}</h2>
    <p class="soft">{t('backupText')}</p>
    <div class="row wrap">
      <button type="button" class="button" disabled={busy} onclick={backUp}>{t('export')}</button>
      <button type="button" class="button" disabled={busy} onclick={() => input.click()}>{t('import')}</button>
      <input
        bind:this={input}
        type="file"
        accept=".zip,application/zip"
        hidden
        onchange={(event) => {
          const file = event.currentTarget.files?.[0]
          if (file) void restore(file)
          event.currentTarget.value = ''
        }}
      />
    </div>
  </section>
</div>

{#if renewing}
  <Confirm
    title={t('renewInvite')}
    text={t('renewInviteText')}
    action={t('renew')}
    onclose={() => (renewing = false)}
    onconfirm={() => attempt(renewInviteCode, t('errorOffline'))}
  />
{/if}
{#if loggingOut}
  <Confirm
    title={t('logout')}
    text={unsent ? `${tn('logoutPending', unsent)} ${t('logoutText')}` : t('logoutText')}
    action={t('logout')}
    onclose={() => (loggingOut = false)}
    onconfirm={async () => {
      if (await recorder.finish()) await syncNow()
      await disconnect()
      go('/', { replace: true })
    }}
  />
{/if}

<style>
  .page {
    width: 100%;
    max-width: 720px;
  }
  .code {
    font-size: 1.4rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    user-select: all;
  }
</style>
