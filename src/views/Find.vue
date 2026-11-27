<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useProgram } from '../composables/useProgram';
import {
  COUNTRIES_BY_NAME,
  WORLD_RD,
  countryByCode,
  dotsOf,
  field,
  formatPeople,
} from '../field/field';
import { trackApplyClick } from '../services/analytics';

// Find your dot: the visitor picks a country and an age. One of that
// country's dots lights up, and three plain lines answer, one per layer
// of the field: you, the research figure where you live, and the program
// that takes you. The answer stays in this browser only (localStorage)
// so a returning visitor finds their dot still lit. Nothing is sent
// anywhere until the visitor picks Apply or Get notified.

const STORE = 'staija.dot';
const route = useRoute();
const code = ref('');
const age = ref<number | null>(null);
const returning = ref(false);

const stepup = useProgram('stepup-scholars');
const dynamerge = useProgram('dynamerge');

const country = computed(() => (field.visitor ? countryByCode.get(field.visitor.code) : null));

function place(c: string, a: number, dot?: number) {
  const dots = dotsOf(c);
  if (!dots.length) return;
  const chosen =
    dot !== undefined && dots.includes(dot) ? dot : dots[Math.floor(Math.random() * dots.length)];
  field.visitor = { code: c, age: a, dot: chosen };
  try {
    localStorage.setItem(STORE, JSON.stringify(field.visitor));
  } catch {
    // Private windows can refuse storage; the dot still shows this visit.
  }
}

function submit(e: Event) {
  e.preventDefault();
  if (!code.value || age.value === null) return;
  returning.value = false;
  place(code.value, age.value);
}

function forget() {
  field.visitor = null;
  returning.value = false;
  try {
    localStorage.removeItem(STORE);
  } catch {
    // Nothing stored.
  }
}

onMounted(() => {
  const q = typeof route.query.country === 'string' ? route.query.country : '';
  if (q && countryByCode.has(q)) {
    code.value = q;
    return;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as {
      code: string;
      age: number;
      dot: number;
    } | null;
    if (saved && countryByCode.has(saved.code)) {
      code.value = saved.code;
      age.value = saved.age;
      returning.value = true;
      place(saved.code, saved.age, saved.dot);
    }
  } catch {
    // Unreadable storage: start fresh.
  }
});

watch(
  () => route.query.country,
  (q) => {
    if (typeof q === 'string' && countryByCode.has(q)) code.value = q;
  },
);

interface Offer {
  slug: 'stepup-scholars' | 'dynamerge';
  short: 'stepup' | 'dynamerge';
  line: string;
  open: boolean;
  resolved: boolean;
  reason: 'upcoming' | 'closed';
}

const offers = computed<Offer[]>(() => {
  const v = field.visitor;
  if (!v) return [];
  const out: Offer[] = [];
  if (v.code === 'NGA' && v.age >= 15 && v.age <= 19) {
    out.push({
      slug: 'stepup-scholars',
      short: 'stepup',
      line: 'StepUp Scholars gives you six months on one research question from your own laptop, a mentor, and a monthly stipend.',
      open: stepup.isApplyOpen.value,
      resolved: stepup.isStatusResolved.value,
      reason: stepup.closedReason.value,
    });
  }
  if (v.age >= 15 && v.age <= 20) {
    out.push({
      slug: 'dynamerge',
      short: 'dynamerge',
      line: 'Dynamerge gives you four funded weeks online with students from across Africa, in AI, biotech, or clean energy.',
      open: dynamerge.isApplyOpen.value,
      resolved: dynamerge.isStatusResolved.value,
      reason: dynamerge.closedReason.value,
    });
  }
  return out;
});

const notYet = computed(() => {
  const v = field.visitor;
  if (!v || offers.value.length) return null;
  if (v.age < 15) {
    const wait = 15 - v.age;
    return `Both programs start at 15, so you can apply in ${wait} ${wait === 1 ? 'year' : 'years'}. Until then, Talks are open to everyone.`;
  }
  return 'Both programs are for students up to 20. You can still join a Talk, or come back as a mentor.';
});

const youLine = computed(() => {
  const c = country.value;
  if (!c) return '';
  if (c.dots === 1) {
    return c.pop === null
      ? `${c.name} is one dot on this map.`
      : `${c.name} is one dot on this map, for its ${formatPeople(c.pop)} people.`;
  }
  return `You are one of ${c.name}'s ${c.dots} dots.`;
});

const researchSentence = computed(() => {
  const c = country.value;
  if (!c) return '';
  if (c.rd === null) {
    return `${c.name} has not reported a figure for researchers per million people since 2012.`;
  }
  const world = WORLD_RD
    ? ` The world figure is ${WORLD_RD.value.toLocaleString('en')} (${WORLD_RD.year}).`
    : '';
  return `Where you live, there are ${c.rd.toLocaleString('en')} researchers for every million people (UNESCO, ${c.rdYear}).${world}`;
});

function target(o: Offer) {
  return o.open ? `/apply/${o.slug}` : `/stay-connected?from=${o.slug}&reason=${o.reason}`;
}
function label(o: Offer) {
  if (o.open) return 'Apply now';
  return o.reason === 'upcoming' ? 'Get notified when it opens' : 'Hear about the next cycle';
}
function onAct(o: Offer) {
  if (o.open) trackApplyClick({ program: o.short, source: 'find_your_dot' });
}
</script>

<template>
  <div class="find">
    <h1 class="field-display">Find your dot</h1>
    <p class="field-lede">
      Tell the map where you live and how old you are. Your answer stays in this browser.
    </p>

    <form class="field-form" @submit="submit">
      <label class="field-label">
        Country
        <select v-model="code" class="field-input" required>
          <option value="" disabled>Choose your country</option>
          <option v-for="c in COUNTRIES_BY_NAME" :key="c.code" :value="c.code">{{ c.name }}</option>
        </select>
      </label>
      <label class="field-label">
        Age
        <input
          v-model.number="age"
          class="field-input age"
          type="number"
          inputmode="numeric"
          min="10"
          max="99"
          required
        />
      </label>
      <p><button type="submit" class="field-action">Light my dot</button></p>
    </form>

    <section v-if="field.visitor && country" class="answer" aria-live="polite">
      <p v-if="returning" class="field-meta">Welcome back. Your dot is still lit.</p>
      <h2 class="field-title">{{ youLine }}</h2>
      <p class="field-lede">{{ researchSentence }}</p>

      <ul v-if="offers.length" class="offers">
        <li v-for="o in offers" :key="o.slug">
          <p class="field-body">{{ o.line }}</p>
          <p v-if="o.resolved" class="offer-act">
            <RouterLink :to="target(o)" class="field-action" @click="onAct(o)">
              {{ label(o) }}
            </RouterLink>
            <RouterLink :to="`/programs/${o.slug}`" class="thread-link">Read about it</RouterLink>
          </p>
        </li>
      </ul>
      <p v-if="offers.length > 1" class="field-meta">
        You can apply to both, and take part in one per calendar year.
      </p>
      <template v-if="notYet">
        <p class="field-body">{{ notYet }}</p>
        <p class="offer-act">
          <RouterLink to="/events" class="field-action is-quiet">See Talks</RouterLink>
          <RouterLink to="/stay-connected" class="thread-link">Stay connected</RouterLink>
        </p>
      </template>

      <p class="field-meta">
        <button type="button" class="forget thread-link" @click="forget">Forget my dot</button>
      </p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | Find your dot */
.find {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.age {
  max-width: 8rem;
}
.field-form p {
  margin: 0.25rem 0 0;
}
.answer {
  margin-top: 3rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--f-line);
}
.answer .field-title {
  margin-top: 0.75rem;
}
.offers {
  list-style: none;
  margin: 1.5rem 0 0;
  padding: 0;
  display: grid;
  gap: 1.75rem;
}
.offer-act {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 1rem 0 0;
}
.forget {
  all: unset;
  cursor: pointer;
  background: linear-gradient(var(--f-stepup), var(--f-stepup)) left bottom / 0% 2px no-repeat;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.forget:focus-visible {
  outline: 2px solid var(--f-stepup);
  outline-offset: 3px;
}
</style>
