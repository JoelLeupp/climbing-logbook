<script lang="ts">
  import { formatDay, t } from '../lib/i18n.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { remove, save, undelete } from '../lib/store.svelte.ts'
  import { toasts } from '../lib/ui.svelte.ts'
  import type { ClimbItem } from '../lib/view.ts'

  let { climb }: { climb: ClimbItem } = $props()

  let text = $state('')
  let editing = $state<string | undefined>()

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!text.trim()) return
    await save('comment', { climbId: climb.id, text }, editing)
    text = ''
    editing = undefined
  }

  async function destroy(id: string) {
    await remove(id)
    toasts.show({ text: t('commentDeleted'), actions: [{ label: t('undo'), run: () => void undelete(id) }] })
  }
</script>

<h2>{t('comments')}</h2>
{#each climb.comments as comment (comment.id)}
  <article>
    <p class="soft small">
      {comment.createdBy === session.userId ? t('you') : (session.nameOf(comment.createdBy) ?? '')},
      {formatDay(new Date(comment.createdAt).toISOString().slice(0, 10))}
    </p>
    <p class="prose">{comment.text}</p>
    {#if comment.createdBy === session.userId}
      <div class="row">
        <button
          type="button"
          class="link small"
          onclick={() => {
            editing = comment.id
            text = comment.text
          }}>{t('edit')}</button
        >
        <button type="button" class="link small" onclick={() => destroy(comment.id)}>{t('delete')}</button>
      </div>
    {/if}
  </article>
{/each}
<form class="stack" onsubmit={submit}>
  <textarea class="input" aria-label={t('comment')} placeholder={t('commentHint')} maxlength="10000" bind:value={text}
  ></textarea>
  {#if text.trim()}<button class="button">{editing ? t('save') : t('sendComment')}</button>{/if}
</form>

<style>
  form {
    gap: 8px;
  }
  .link {
    min-height: 44px;
    padding-right: 12px;
  }
</style>
