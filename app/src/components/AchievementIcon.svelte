<script lang="ts">
  import CalendarHeart from '@lucide/svelte/icons/calendar-heart'
  import CheckCheck from '@lucide/svelte/icons/check-check'
  import Flag from '@lucide/svelte/icons/flag'
  import History from '@lucide/svelte/icons/history'
  import MapPin from '@lucide/svelte/icons/map-pin'
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Users from '@lucide/svelte/icons/users'
  import Zap from '@lucide/svelte/icons/zap'
  import { gradeTier } from '@logbook/shared'
  import type { Achievement, BadgeId } from '../lib/achievements.ts'

  let { item }: { item: Achievement } = $props()
  const icons: Record<BadgeId, typeof Zap> = {
    stubborn: RotateCw,
    comeback: History,
    areas5: MapPin,
    areas10: MapPin,
    areas25: MapPin,
    sector: CheckCheck,
    pioneer: Flag,
    everyone: Users,
    newYear: CalendarHeart,
    flashDay: Zap,
  }
  const tier = $derived(item.type === 'step' ? gradeTier(item.grade) : 0)
</script>

<!-- Always next to its title, so there is nothing to add for a screen reader. -->
<span
  class={['icon mono', { open: !item.earned, 'dark-text': tier === 1 || tier === 3 }]}
  style:--tier={tier ? `var(--tier-${tier})` : 'var(--moss)'}
  aria-hidden="true"
>
  {#if item.type === 'step'}
    {item.grade}
  {:else}
    {const Icon = $derived(icons[item.badge])}
    <Icon size={20} />
  {/if}
</span>

<style>
  .icon {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border: 2px solid var(--tier);
    border-radius: 50%;
    background: var(--tier);
    color: var(--bg);
    font-size: 0.9375rem;
    font-weight: 650;
  }
  .dark-text {
    color: var(--tier-7);
  }
  .open {
    border: 2px dashed var(--line);
    background: none;
    color: var(--ink-soft);
  }
</style>
