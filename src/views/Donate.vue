<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import { RouterLink } from 'vue-router';
import { donationsEnabled } from '../config/features';

// Donate, at the margin. Donations stay closed until the compliance work
// is finished (src/config/features.ts); until then the page says so.
const DonateCheckout = defineAsyncComponent(
  () => import('../components/donate/DonateCheckout.vue'),
);
</script>

<template>
  <DonateCheckout v-if="donationsEnabled" />
  <div v-else class="donate">
    <h1 class="field-display">Donations open soon.</h1>
    <p class="field-lede">
      We are finishing the compliance work needed to accept donations responsibly. This page will
      take donations as soon as that is done.
    </p>
    <p class="field-body">Until then, the most useful thing you can give is time.</p>
    <p class="act">
      <RouterLink to="/get-involved" class="field-action">Mentor a scholar</RouterLink>
      <RouterLink to="/stay-connected" class="thread-link">Stay connected</RouterLink>
    </p>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | donate */
.donate {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.act {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 1.75rem 0 0;
}
</style>
