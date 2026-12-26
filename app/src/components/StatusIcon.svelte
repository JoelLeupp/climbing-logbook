<script lang="ts">
  import type { LogStatus } from '@logbook/shared'
  import Bookmark from '@lucide/svelte/icons/bookmark'
  import Check from '@lucide/svelte/icons/check'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Zap from '@lucide/svelte/icons/zap'
  import { t } from '../lib/i18n.svelte.ts'

  let { status, size = 18 }: { status: LogStatus; size?: number } = $props()
  const icons = { flash: Zap, redpoint: Check, project: RotateCw, todo: Bookmark }
  const Icon = $derived(icons[status])
</script>

<span class={status} role="img" aria-label={t(status)} title={t(status)}><Icon {size} strokeWidth={2.4} /></span>

<style>
  span {
    display: inline-flex;
    flex: none;
    color: var(--ink-soft);
  }
  .flash {
    color: var(--moss);
  }
  .flash :global(svg) {
    fill: currentColor;
  }
  .redpoint {
    color: var(--clay);
  }
</style>
