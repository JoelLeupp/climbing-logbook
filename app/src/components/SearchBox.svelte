<script lang="ts">
  import Search from '@lucide/svelte/icons/search'
  import { t } from '../lib/i18n.svelte.ts'

  let { value = $bindable() }: { value: string } = $props()
</script>

<label>
  <span class="visually-hidden">{t('searchLogbook')}</span>
  <Search size={18} />
  <input class="input" type="search" placeholder={t('searchLogbook')} bind:value />
</label>

<style>
  label {
    position: relative;
    display: block;
  }
  label :global(svg) {
    position: absolute;
    left: 13px;
    top: 14px;
    color: var(--ink-soft);
    pointer-events: none;
  }
  input {
    padding-left: 40px;
  }
</style>
