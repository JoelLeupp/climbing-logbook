<script lang="ts">
  import { gradeTier } from '@logbook/shared'
  import { t } from '../lib/i18n.svelte.ts'

  let { grade, large = false }: { grade: string | null; large?: boolean } = $props()
  const tier = $derived(gradeTier(grade))
</script>

<span
  class={['badge mono', { large, 'dark-text': tier === 1 || tier === 3 }]}
  style:--tier="var(--tier-{tier})"
  title={grade ? undefined : t('noGrade')}>{grade ?? '?'}</span
>

<style>
  .badge {
    display: inline-block;
    min-width: 46px;
    padding: 3px 8px;
    border-radius: var(--radius-s);
    background: var(--tier);
    color: var(--bg);
    font-size: 0.875rem;
    font-weight: 650;
    line-height: 1.4;
    text-align: center;
    flex: none;
  }
  .dark-text {
    color: var(--tier-7);
  }
  .large {
    min-width: 62px;
    padding: 6px 12px;
    font-size: 1.15rem;
  }
</style>
