<script lang="ts">
  import Segmented from '../components/Segmented.svelte'
  import { LANGUAGES, i18n, t, tn } from '../lib/i18n.svelte.ts'
  import { db } from '../lib/db.ts'
  import { isNative, ownServer } from '../lib/platform.ts'
  import { go } from '../lib/router.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { ServerError, authenticate, connect } from '../lib/sync.svelte.ts'

  let { mode, code }: { mode: 'welcome' | 'login' | 'register'; code: string } = $props()

  // svelte-ignore state_referenced_locally
  let form = $state({
    server: session.account?.server ?? ownServer,
    name: '',
    email: session.account?.user.email ?? '',
    password: '',
    inviteCode: code,
    groupName: '',
  })
  // svelte-ignore state_referenced_locally
  let joining = $state<'new' | 'join'>(code ? 'join' : 'new')
  let error = $state('')
  let busy = $state(false)

  const count = $derived(session.account ? 0 : store.view.areas.length + store.view.climbs.length)

  /** Accepts "logbook.example.com" and "192.168.1.20:8787" as typed on a phone. */
  function serverUrl(input: string): string {
    const text = input.trim().replace(/\/+$/, '')
    if (/^https?:\/\//.test(text)) return text
    return /^(localhost|[\d.]+)(:\d+)?$/.test(text) ? `http://${text}` : `https://${text}`
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    busy = true
    error = ''
    try {
      const server = serverUrl(form.server)
      const { email, password, name, inviteCode, groupName } = form
      const input =
        mode === 'login'
          ? { email, password }
          : { email, password, name, ...(joining === 'join' ? { inviteCode } : { groupName }) }
      const result = await authenticate(server, mode === 'login' ? 'login' : 'register', input)
      if (session.account && session.account.user.id !== result.user.id) {
        error = t('otherAccount', { name: session.account.user.name })
        return
      }
      await connect(server, result)
      go('/', { replace: true })
    } catch (cause) {
      const messages: Partial<Record<string, string>> = {
        offline: t('errorOffline'),
        invalid_login: t('errorLogin'),
        invalid_invite: t('errorInvite'),
        invite_required: t('errorInviteRequired'),
        email_taken: t('errorEmailTaken'),
        too_many_attempts: t('errorTooMany'),
      }
      error = (cause instanceof ServerError && messages[cause.code]) || t('errorUnknown')
    } finally {
      busy = false
    }
  }
</script>

<main>
  <div class="box stack">
    <div class="row brand"><img src="./icon.svg" alt="" width="44" height="44" /><strong>Climbing Logbook</strong></div>
    {#if mode === 'welcome'}
      <h1>{t('welcome')}</h1>
      <p class="soft">{t('welcomeText')}</p>
      <a class="button primary" href="#/register">{t('createAccount')}</a>
      <a class="button" href="#/login">{t('login')}</a>
      <div class="alone stack">
        <button type="button" class="button quiet" onclick={() => db.setMeta('localOnly', true)}>
          {t('useAlone')}
        </button>
        <p class="soft small">{t('useAloneText')}</p>
      </div>
    {:else}
      <h1>{mode === 'login' ? t('login') : t('createAccount')}</h1>
      <form class="stack" onsubmit={submit}>
        {#if isNative}
          <label class="field">
            <span>{t('server')}</span>
            <input
              class="input"
              required
              inputmode="url"
              autocapitalize="none"
              autocomplete="url"
              placeholder="logbook.example.com"
              bind:value={form.server}
            />
          </label>
        {/if}
        {#if mode === 'register'}
          <Segmented
            fill
            label={t('group')}
            options={[
              { id: 'new', label: t('newGroup') },
              { id: 'join', label: t('joinGroup') },
            ]}
            bind:value={joining}
          />
          {#if joining === 'join'}
            <label class="field">
              <span>{t('inviteCode')}</span>
              <input
                class="input mono"
                required
                autocapitalize="characters"
                autocomplete="off"
                maxlength="40"
                bind:value={form.inviteCode}
              />
            </label>
          {:else}
            <label class="field">
              <span>{t('groupName')}</span>
              <input class="input" maxlength="60" bind:value={form.groupName} />
            </label>
          {/if}
          <label class="field">
            <span>{t('yourName')}</span>
            <input class="input" required maxlength="60" pattern=".*\S.*" autocomplete="name" bind:value={form.name} />
          </label>
        {/if}
        <label class="field">
          <span>{t('email')}</span>
          <input class="input" type="email" required autocomplete="email" bind:value={form.email} />
        </label>
        <label class="field">
          <span>{mode === 'login' ? t('password') : t('newPassword')}</span>
          <input
            class="input"
            type="password"
            required
            minlength={mode === 'login' ? undefined : 8}
            autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
            bind:value={form.password}
          />
        </label>
        {#if count}<p class="note">{tn('handover', count)}</p>{/if}
        {#if error}<p class="note bad" role="alert">{error}</p>{/if}
        <button class="button primary" disabled={busy}>{mode === 'login' ? t('login') : t('createAccount')}</button>
      </form>
      <p>
        {#if mode === 'login'}<a class="link" href="#/register">{t('toRegister')}</a>
        {:else}<a class="link" href="#/login">{t('toLogin')}</a>{/if}
      </p>
      <p><a class="link soft" href="#/">{t('back')}</a></p>
    {/if}
    <Segmented
      label={t('language')}
      options={LANGUAGES.map(({ id, name }) => ({ id, label: name }))}
      bind:value={() => i18n.language, (language) => i18n.set(language)}
    />
  </div>
</main>

<style>
  main {
    display: grid;
    justify-items: center;
    align-items: center;
    min-height: 100dvh;
    padding: calc(24px + var(--safe-top)) calc(var(--gutter) + var(--safe-right)) calc(32px + var(--safe-bottom))
      calc(var(--gutter) + var(--safe-left));
  }
  .box {
    width: min(420px, 100%);
  }
  .brand {
    gap: 12px;
    margin-bottom: 8px;
    font-size: 1.1rem;
  }
  .brand img {
    border-radius: 10px;
  }
  .alone {
    gap: 4px;
    margin-bottom: 16px;
    text-align: center;
  }
</style>
