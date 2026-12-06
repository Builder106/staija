<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { usePermissions } from '../composables/usePermissions';
import { donationsEnabled } from '../config/features';
import { COUNTRIES_BY_NAME, DATA, field, formatPeople } from '../field/field';
import { GLOBE } from '../field/globe';

const { isAuthenticated } = useAuth();
const { isAdmin, isStaff, isMentor, isStudent, isAlumni } = usePermissions();

const portalTarget = computed(() => {
  if (isAdmin.value) return { label: 'Admin portal', to: '/admin' };
  if (isStaff.value) return { label: 'Staff portal', to: '/staff' };
  if (isStudent.value) return { label: 'Learning portal', to: '/learn' };
  if (isAlumni.value) return { label: 'Alumni portal', to: '/alumni' };
  if (isMentor.value) return { label: 'Mentor portal', to: '/mentor' };
  return { label: 'Applicant dashboard', to: '/applicant' };
});

// The plain way through: every place on the globe as an ordinary link,
// and every country's figures as a searchable ledger synced to the globe.
const groups = computed(() => [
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
      ...(isAuthenticated.value
        ? [portalTarget.value, { label: 'Account settings', to: '/account/settings' }]
        : [{ label: 'Sign in', to: '/login' }]),
    ],
  },
]);

const query = ref('');
const onlyReported = ref(false);
const maxRd = Math.max(1, ...COUNTRIES_BY_NAME.map((c) => c.rd ?? 0));
const filteredCountries = computed(() => {
  const q = query.value.trim().toLowerCase();
  return COUNTRIES_BY_NAME.filter((c) => {
    if (onlyReported.value && c.rd === null) return false;
    if (q && !c.name.toLowerCase().includes(q)) return false;
    return true;
  });
});

function barWidth(rd: number | null) {
  if (rd === null || rd <= 0) return '0%';
  return `${Math.max(3, Math.round((rd / maxRd) * 100))}%`;
}
function preview(code: string | null) {
  field.previewCountry = code;
}

const rdSource = DATA.meta.sources.find((s) => s.id === 'rd');
const lead = (s: (typeof DATA.meta.sources)[number]) =>
  `${s.origin}. ${s.label}.${s.via ? ` ${s.via}.` : ''} `;
</script>

<template>
  <div class="index">
    <h1 class="field-display">Index</h1>
    <p class="field-lede">Every place on the globe as a list, and every country's figures.</p>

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

      <div class="ledger-controls">
        <search class="ledger-search">
          <label class="field-label">
            Filter countries
            <input
              v-model="query"
              class="field-input"
              type="search"
              placeholder="Nigeria, Kenya..."
            />
          </label>
        </search>
        <div class="thread-tabs ledger-tabs" role="group" aria-label="Filter countries by data">
          <button
            type="button"
            class="thread-tab"
            :aria-pressed="!onlyReported"
            @click="onlyReported = false"
          >
            All ({{ COUNTRIES_BY_NAME.length }})
          </button>
          <button
            type="button"
            class="thread-tab"
            :aria-pressed="onlyReported"
            @click="onlyReported = true"
          >
            With research figures
          </button>
        </div>
      </div>

      <div class="table-wrap" @pointerleave="preview(null)">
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
            <tr
              v-for="c in filteredCountries"
              :key="c.code"
              @pointerenter="preview(c.code)"
              @focusin="preview(c.code)"
              @focusout="preview(null)"
            >
              <th scope="row">
                <RouterLink
                  :to="{ path: '/find', query: { country: c.code } }"
                  class="thread-link"
                  >{{ c.name }}</RouterLink
                >
              </th>
              <td class="field-num">
                <template v-if="c.pop !== null"
                  >{{ formatPeople(c.pop) }} ({{ c.popYear }})</template
                >
                <template v-else>Under one million</template>
              </td>
              <td class="field-num">{{ c.dots }}</td>
              <td class="field-num">
                <template v-if="c.rd !== null">
                  <span>{{ c.rd.toLocaleString('en') }} ({{ c.rdYear }})</span>
                  <span class="rd-bar" aria-hidden="true">
                    <span class="rd-fill" :style="{ width: barWidth(c.rd) }" />
                  </span>
                </template>
                <template v-else>No figure</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="field-part">
      <h2 class="field-title">Sources</h2>
      <ul class="sources">
        <li v-for="src in DATA.meta.sources" :key="src.id">
          {{ lead(src)
          }}<a :href="src.url" rel="noopener" target="_blank">{{
            src.url.replace('https://', '')
          }}</a
          >{{ `. ${src.licence}.` }}
        </li>
      </ul>
      <p class="field-meta">
        The globe uses the same sources for every country on Earth, fetched
        {{ GLOBE.meta.fetched }}. {{ GLOBE.meta.placement }} Stalk heights are linear, so the gaps
        are drawn as they are.
      </p>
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
.sources {
  margin: 1rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.9375rem;
}
.sources a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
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
.ledger-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 1rem 2rem;
  margin-top: 1.5rem;
}
.ledger-search {
  flex: 1 1 13rem;
  max-width: 18rem;
}
.ledger-tabs {
  margin: 0;
}
.table-wrap {
  margin-top: 1.25rem;
  overflow-x: auto;
}
.rd-bar {
  display: block;
  margin-top: 0.28rem;
  height: 2px;
  width: 100%;
  background: var(--f-line);
}
.rd-fill {
  display: block;
  height: 100%;
  background: var(--f-stepup);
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
