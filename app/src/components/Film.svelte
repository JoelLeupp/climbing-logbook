<script lang="ts">
  import type { Snippet } from 'svelte'

  /** A map that plays something, with what belongs to it below on a phone and at the side otherwise. */
  let { map, children }: { map: Snippet; children: Snippet } = $props()
</script>

<div class="film">
  <div class="map">{@render map()}</div>
  <div class="panel">{@render children()}</div>
</div>

<style>
  .film {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
  }
  .map {
    position: relative;
    flex: 1;
    min-height: 220px;
  }
  .map > :global(.map) {
    position: absolute;
    inset: 0;
  }
  .panel {
    display: grid;
    gap: 10px;
    align-content: start;
    padding: 8px var(--gutter) 12px;
    border-top: 1px solid var(--line);
  }
  @media (min-width: 860px) {
    .film {
      flex: none;
      flex-direction: row-reverse;
      height: calc(100dvh - 60px - var(--safe-top) - var(--safe-bottom));
    }
    .panel {
      width: 400px;
      padding: 12px 20px 24px;
      border-top: 0;
      border-right: 1px solid var(--line);
      overflow-y: auto;
    }
  }
</style>
