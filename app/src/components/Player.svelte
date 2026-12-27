<script lang="ts">
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import { t } from '../lib/i18n.svelte.ts'

  /** Play, a timeline to drag, and the speed. It only moves `time`, the screen shows what belongs to it. */
  let {
    time = $bindable(),
    duration,
    label,
    playing = $bindable(false),
  }: {
    /** Milliseconds from 0 to `duration`. */
    time: number
    duration: number
    /** What the current time means, such as a date. */
    label: string
    playing?: boolean
  } = $props()

  const SPEEDS = [1, 2, 4]
  let speed = $state(1)

  $effect(() => {
    if (!playing) return
    let last = performance.now()
    let request = requestAnimationFrame(function step(now) {
      // After a pause of the page it goes on where it was, instead of jumping ahead.
      time = Math.min(duration, time + Math.min(100, now - last) * speed)
      last = now
      if (time >= duration) playing = false
      else request = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(request)
  })

  function toggle() {
    if (!playing && time >= duration) time = 0
    playing = !playing
  }
</script>

<div class="row">
  <button type="button" class="button primary icon" aria-label={playing ? t('pause') : t('play')} onclick={toggle}>
    {#if playing}<Pause size={20} fill="currentColor" />{:else}<Play size={20} fill="currentColor" />{/if}
  </button>
  <input
    class="grow"
    type="range"
    min="0"
    max={duration}
    step={duration / 500}
    aria-label={t('timeline')}
    aria-valuetext={label}
    bind:value={
      () => time,
      (value) => {
        playing = false
        time = value
      }
    }
  />
  <button
    type="button"
    class="button quiet icon mono"
    aria-label="{t('speed')} {speed}×"
    onclick={() => (speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}>{speed}×</button
  >
</div>

<style>
  input {
    height: 44px;
    margin: 0;
  }
</style>
