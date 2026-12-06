<script setup lang="ts">
import { RouterLink } from 'vue-router';

// The 404: one dot off the coast with a loose thread (drawn by the field).
</script>

<template>
  <div class="lost">
    <h1 class="field-display">This page isn't here.</h1>
    <p class="field-lede">The link may be old, or the page may have moved.</p>
    <p class="act">
      <RouterLink to="/" class="field-action">Back home</RouterLink>
      <RouterLink to="/index" class="thread-link">Open the Index</RouterLink>
    </p>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | 404 */
.lost {
  padding-top: clamp(2rem, 1rem + 8vh, 7rem);
}
.act {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 1.75rem 0 0;
}
</style>
