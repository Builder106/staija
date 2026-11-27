<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { donationsEnabled } from '../config/features';
import { COUNTRIES_BY_NAME, DATA, formatPeople } from '../field/field';

// The plain way through: every place on the field as an ordinary link,
// and every country's figures as a table. It is the keyboard,
// screen-reader and no-map route.
const groups = [
  {
    title: 'Programs',
    links: [
      { label: 'StepUp Scholars', to: '/programs/stepup-scholars', note: 'Nigeria, ages 15 to 19' },
      { label: 'Dynamerge', to: '/programs/dynamerge', note: 'Any African country, ages 15 to 20' },
      { label: 'Find your dot', to: '/find', note: 'Which program takes you' },
    ],
  },
  {
    title: 'Around the field',
    links: [
      { label: 'Talks and events', to: '/events' },
      { label: 'Stories', to: '/blog' },
      { label: 'Mentors and partners', to: '/get-involved' },
    ],
  },
  {
    title: 'STAIJA',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Stay connected', to: '/stay-connected' },
      ...(donationsEnabled ? [{ label: 'Donate', to: '/donate' }] : []),
      { label: 'Press', to: '/press' },
      { label: 'Contact', to: '/contact' },
      { label: 'Sign in', to: '/login' },
    ],
  },
];
const rdSource = DATA.meta.sources.find((s) => s.id === 'rd');
</script>

<template>
  <div class="index">
    <h1 class="field-display">Index</h1>
    <p class="field-lede">Every place on the field as a list, and every country's figures.</p>

    <section v-for="group in groups" :key="group.title" class="group">
      <h2 class="group-title">{{ group.title }}</h2>
      <ul>
        <li v-for="link in group.links" :key="link.to">
          <RouterLink :to="link.to" class="thread-link index-link">{{ link.label }}</RouterLink>
          <span v-if="'note' in link" class="field-meta">{{ link.note }}</span>
        </li>
      </ul>
    </section>

    <section class="field-part">
      <h2 class="field-title">Countries</h2>
      <p class="field-body">
        Dots are people: one per million, at least one per country. Research figures are researchers
        in R&amp;D per million people, from {{ rdSource?.origin }}, the latest year each country
        reports since 2012.
      </p>
      <div class="table-wrap">
        <table>
          <caption class="sr-only">
            Population, dots and researchers per million people for each country
          </caption>
          <thead>
            <tr>
              <th scope="col">Country</th>
              <th scope="col">People</th>
              <th scope="col">Dots</th>
              <th scope="col">Researchers per million</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in COUNTRIES_BY_NAME" :key="c.code">
              <th scope="row">
                <RouterLink :to="{ path: '/find', query: { country: c.code } }">{{
                  c.name
                }}</RouterLink>
              </th>
              <td class="field-num">
                <template v-if="c.pop !== null"
                  >{{ formatPeople(c.pop) }} ({{ c.popYear }})</template
                >
                <template v-else>Under one million</template>
              </td>
              <td class="field-num">{{ c.dots }}</td>
              <td class="field-num">
                <template v-if="c.rd !== null"
                  >{{ c.rd.toLocaleString('en') }} ({{ c.rdYear }})</template
                >
                <template v-else>No figure</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | the Index */
.index {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.group {
  margin-top: 2.5rem;
}
.group-title {
  margin: 0 0 0.75rem;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--f-muted);
}
.group ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.6rem;
}
.group li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.9rem;
}
.group .field-meta {
  margin: 0;
}
.index-link {
  font-family: var(--f-display);
  font-size: 1.5rem;
}
.table-wrap {
  margin-top: 1.25rem;
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9375rem;
}
th,
td {
  padding: 0.45rem 0.75rem 0.45rem 0;
  border-bottom: 1px solid var(--f-line);
  text-align: left;
  vertical-align: baseline;
}
thead th {
  font-weight: 600;
  color: var(--f-muted);
}
tbody th {
  font-weight: 500;
}
tbody th a {
  color: inherit;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
