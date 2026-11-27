<script setup lang="ts">
import { RouterLink } from 'vue-router';
import ThemeToggle from '../components/ThemeToggle.vue';
import { donationsEnabled } from '../config/features';
import { DATA, WORLD_RD, type Source } from './field';

// The map's legend closes every sheet: the key, the sources with full
// citations, and the utility places that are not on the map.
const year = new Date().getFullYear();
// Built as strings: Vue drops whitespace at line breaks between tags.
const lead = (s: Source) => `${s.origin}. ${s.label}.${s.via ? ` ${s.via}.` : ''} `;
</script>

<template>
  <section class="legend" aria-labelledby="legend-title">
    <h2 id="legend-title" class="legend-title">Legend</h2>

    <dl class="key">
      <div>
        <dt><span class="swatch swatch-dot" aria-hidden="true" />Dot</dt>
        <dd>A million people, placed at random inside their country.</dd>
      </div>
      <div>
        <dt><span class="swatch swatch-halo" aria-hidden="true" />Halo</dt>
        <dd>
          Researchers per million people in that country<template v-if="WORLD_RD">
            (the world figure is {{ WORLD_RD.value.toLocaleString('en') }},
            {{ WORLD_RD.year }})</template
          >.
        </dd>
      </div>
      <div>
        <dt><span class="swatch swatch-thread" aria-hidden="true" />Thread</dt>
        <dd>A mentor or a program reaching a student where they live.</dd>
      </div>
    </dl>

    <div class="sources">
      <h3 class="legend-sub">Sources</h3>
      <ul>
        <li v-for="s in DATA.meta.sources" :key="s.id">
          {{ lead(s)
          }}<a :href="s.url" rel="noopener" target="_blank">{{ s.url.replace('https://', '') }}</a
          >{{ `. ${s.licence}.` }}
        </li>
      </ul>
      <p class="fetched">
        Figures are the latest year each country reports, fetched {{ DATA.meta.fetched }}. Research
        figures since 2012 only. The Index lists every country with its year.
      </p>
    </div>

    <nav class="utility" aria-label="Also on the field">
      <RouterLink to="/events">Talks and events</RouterLink>
      <RouterLink to="/blog">Stories</RouterLink>
      <RouterLink to="/get-involved">Mentors and partners</RouterLink>
      <RouterLink to="/about">About</RouterLink>
      <RouterLink to="/stay-connected">Stay connected</RouterLink>
      <RouterLink v-if="donationsEnabled" to="/donate">Donate</RouterLink>
      <RouterLink to="/press">Press</RouterLink>
      <RouterLink to="/contact">Contact</RouterLink>
      <RouterLink to="/index">Index</RouterLink>
    </nav>

    <div class="end">
      <ThemeToggle />
      <p class="fetched">STAIJA {{ year }}</p>
    </div>
  </section>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | the legend */
.legend {
  margin-top: clamp(4rem, 3rem + 6vh, 7rem);
  padding: 1.5rem 0 2.5rem;
  border-top: 1px solid var(--f-line);
  font-size: 0.9375rem;
}
.legend-title {
  font-family: var(--f-display);
  font-size: 1.4rem;
}
.legend-sub {
  margin: 0 0 0.5rem;
  font-size: 0.9375rem;
  font-weight: 600;
}
.key {
  display: grid;
  gap: 0.6rem;
  margin: 1rem 0 0;
}
.key div {
  display: grid;
  grid-template-columns: 6rem 1fr;
  gap: 0.75rem;
}
.key dt {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
}
.key dd {
  margin: 0;
  color: var(--f-muted);
}
.swatch {
  display: inline-block;
  flex: none;
}
.swatch-dot {
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--f-ink);
}
.swatch-halo {
  width: 0.9rem;
  height: 0.9rem;
  border-radius: 50%;
  background: color-mix(in oklab, var(--f-halo) 45%, transparent);
}
.swatch-thread {
  width: 0.9rem;
  height: 1.5px;
  background: var(--f-stepup);
}
.sources {
  margin-top: 1.75rem;
}
.sources ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.4rem;
  color: var(--f-muted);
}
.sources a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  overflow-wrap: anywhere;
}
.fetched {
  margin: 0.75rem 0 0;
  color: var(--f-muted);
  font-size: 0.875rem;
}
.utility {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 1.75rem;
}
.utility a {
  color: var(--f-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: var(--f-line);
  transition: text-decoration-color 0.3s var(--f-ease);
}
.utility a:hover,
.utility a:focus-visible {
  text-decoration-color: var(--f-stepup);
}
.end {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1.75rem;
}
.end .fetched {
  margin: 0;
}
@media (max-width: 480px) {
  .key div {
    grid-template-columns: 1fr;
    gap: 0.15rem;
  }
}
</style>
