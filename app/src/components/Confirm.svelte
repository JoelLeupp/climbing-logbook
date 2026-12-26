<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts'
  import Dialog from './Dialog.svelte'

  let {
    title,
    text,
    action,
    onconfirm,
    onclose,
  }: { title: string; text: string; action: string; onconfirm: () => unknown; onclose: () => void } = $props()
</script>

<Dialog {title} {onclose}>
  <div class="stack">
    <p class="prose">{text}</p>
    <div class="pair">
      <button type="button" class="button" onclick={onclose}>{t('cancel')}</button>
      <button
        type="button"
        class="button danger solid"
        onclick={() => {
          onclose()
          onconfirm()
        }}>{action}</button
      >
    </div>
  </div>
</Dialog>
