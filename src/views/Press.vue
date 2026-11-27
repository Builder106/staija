<script setup lang="ts">
import { RouterLink } from 'vue-router';

// Press, in the legend: one address, the real brand files, and the map's
// sources for anyone quoting its figures.
const PRESS = 'press@staija.org';
const ASSETS = [
  { label: 'Wordmark for light backgrounds (SVG)', href: '/staija-wordmark-light.svg' },
  { label: 'Wordmark for dark backgrounds (SVG)', href: '/staija-wordmark-dark.svg' },
  { label: 'Logo tile (PNG)', href: '/STAIJA.png' },
];
</script>

<template>
  <div class="press">
    <h1 class="field-display">Press</h1>
    <p class="field-lede">
      For interviews or background on STAIJA's programs, write to
      <a :href="`mailto:${PRESS}?subject=Press%20inquiry`">{{ PRESS }}</a>.
    </p>

    <section class="field-part">
      <h2 class="field-title">Brand files</h2>
      <ul class="field-rows">
        <li v-for="a in ASSETS" :key="a.href">
          <a :href="a.href" class="field-row" download>
            <span class="field-row-title">{{ a.label }}</span>
          </a>
        </li>
      </ul>
    </section>

    <section class="field-part">
      <h2 class="field-title">Quoting the map</h2>
      <p class="field-body">
        The map's figures come from UNESCO and the United Nations through the World Bank, and every
        country's numbers and years are in the <RouterLink to="/index">Index</RouterLink>. Please
        cite those sources, not STAIJA, for the figures.
      </p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | press */
.press {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
</style>
