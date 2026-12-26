<script lang="ts">
  import { t } from '../lib/i18n.svelte.ts'
</script>

<div class="page stack">
  <h1>{t('notFound')}</h1>
  <p class="soft">{t('notFoundText')}</p>
  <a class="button" href="#/">{t('toAreas')}</a>
</div>
