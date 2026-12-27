<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import type { Snippet } from 'svelte'
  import { t } from '../lib/i18n.svelte.ts'
  import { openDialogs } from '../lib/platform.ts'

  let {
    title,
    onclose,
    children,
    wide = false,
  }: { title: string; onclose: () => void; children: Snippet; wide?: boolean } = $props()

  function show(element: HTMLDialogElement) {
    const close = () => onclose()
    element.showModal()
    openDialogs.push(close)
    return () => void openDialogs.splice(openDialogs.indexOf(close), 1)
  }
</script>

<dialog class={{ wide }}
  aria-label={title}
  {@attach show}
  oncancel={(event) => {
    // The file picker inside a dialog fires a bubbling cancel event too.
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    onclose()
  }}
>
  <header>
    <h2>{title}</h2>
    <button type="button" class="button quiet icon" aria-label={t('close')} onclick={onclose}><X /></button>
  </header>
  <div class="content">{@render children()}</div>
</dialog>

<style>
  dialog {
    width: min(520px, 100vw);
    max-width: none;
    max-height: min(92dvh, 900px, 100dvh - 2 * max(var(--safe-top), var(--safe-bottom)));
    padding: 0;
    border: 0;
    border-radius: var(--radius-l);
    background: var(--bg);
    color: inherit;
    box-shadow: 0 20px 60px rgb(28 27 25 / 0.35);
    overflow: hidden;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
    animation: rise 0.2s ease-out;
  }
  .wide {
    width: min(680px, 100vw);
  }
  dialog::backdrop {
    background: rgb(28 27 25 / 0.5);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 10px 10px 20px;
    border-bottom: 1px solid var(--hairline);
  }
  .content {
    padding: 18px 20px calc(20px + var(--safe-bottom));
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* A sheet from the bottom on phones, within reach of the thumb. */
  @media (max-width: 859px) {
    dialog {
      width: 100vw;
      margin: auto 0 0;
      padding: 0 var(--safe-right) 0 var(--safe-left);
      max-height: calc(100dvh - 24px - var(--safe-top));
      border-radius: var(--radius-l) var(--radius-l) 0 0;
    }
  }
  @keyframes rise {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
</style>
