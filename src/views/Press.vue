<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import { RouterLink } from 'vue-router';

// Press, in the legend: one address, live brand asset specimens, short
// copyable description, and the map's sources for anyone quoting figures.
const PRESS = 'press@staija.org';
const ASSETS = [
  {
    label: 'Wordmark for dark backgrounds',
    format: 'SVG',
    href: '/staija-wordmark-dark.svg',
    bg: 'dark',
  },
  {
    label: 'Wordmark for light backgrounds',
    format: 'SVG',
    href: '/staija-wordmark-light.svg',
    bg: 'light',
  },
  { label: 'Logo tile', format: 'PNG', href: '/STAIJA.png', bg: 'dark' },
] as const;

const BOILERPLATE =
  'STAIJA brings research mentorship, stipends, and open questions to African students aged 15 to 20 where they already live, through StepUp Scholars in Nigeria and Dynamerge across the continent.';

const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
async function copyBoilerplate() {
  try {
    await navigator.clipboard.writeText(BOILERPLATE);
    copied.value = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => (copied.value = false), 2000);
  } catch {
    // Clipboard unavailable; the text remains visible below.
  }
}
onUnmounted(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <div class="press">
    <h1 class="field-display">Press</h1>
    <p class="field-lede">
      For interviews or background on STAIJA's programs, write to
      <a :href="`mailto:${PRESS}?subject=Press%20inquiry`">{{ PRESS }}</a>.
    </p>

    <section class="field-part">
      <h2 class="field-title">Short description</h2>
      <p class="field-body">{{ BOILERPLATE }}</p>
      <p class="copy-act">
        <button type="button" class="link-button" @click="copyBoilerplate">
          {{ copied ? 'Copied description' : 'Copy description' }}
        </button>
      </p>
    </section>

    <section class="field-part">
      <h2 class="field-title">Brand files</h2>
      <ul class="specimens">
        <li v-for="a in ASSETS" :key="a.href" class="specimen">
          <div class="swatch" :class="`is-${a.bg}`">
            <img :src="a.href" :alt="a.label" loading="lazy" />
          </div>
          <div class="specimen-meta">
            <a :href="a.href" class="thread-link specimen-link" download>
              Download {{ a.label.toLowerCase() }}
            </a>
            <span class="field-meta">{{ a.format }}</span>
          </div>
        </li>
      </ul>
    </section>

    <section class="field-part">
      <h2 class="field-title">Quoting our figures</h2>
      <p class="field-body">
        The research and population figures come from UNESCO and the United Nations, through the
        World Bank. Please cite them, not STAIJA. The <RouterLink to="/index">Index</RouterLink>
        lists every country's numbers.
      </p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | press */
.press {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.copy-act {
  margin: 0.75rem 0 0;
}
.specimens {
  list-style: none;
  margin: 1.5rem 0 0;
  padding: 0;
  display: grid;
  gap: 1.5rem;
  max-width: 32rem;
}
.specimen {
  display: grid;
  gap: 0.6rem;
}
.swatch {
  display: flex;
  align-items: center;
  padding: 1.25rem 1.5rem;
  min-height: 5rem;
  border: 1px solid var(--f-line);
}
.swatch.is-dark {
  background:
    linear-gradient(rgb(22 10 51 / 0.88), rgb(22 10 51 / 0.88)),
    url('../field/adire.svg') 0 0 / 180px 180px,
    #160a33;
}
.swatch.is-light {
  background:
    linear-gradient(rgb(239 232 251 / 0.94), rgb(239 232 251 / 0.94)),
    url('../field/adire.svg') 0 0 / 180px 180px,
    #efe8fb;
}
.swatch img {
  display: block;
  max-height: 2.5rem;
  max-width: 12rem;
  width: auto;
  height: auto;
}
.specimen-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.specimen-meta .field-meta {
  margin: 0;
}
.specimen-link {
  font-weight: 600;
}
</style>
