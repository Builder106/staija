<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { gsap, ScrollTrigger } from '../components/programs/programMotion';
import { useProgram } from '../composables/useProgram';
import { countryByCode, field, WORLD_RD } from '../field/field';

// The home sheet is About's founding sentence, one clause at a time.
// Each clause switches on one layer of the field: people, then the
// research halos, then the threads. Scrolling a clause past the middle of
// the screen (or pressing it) advances the field.
const root = ref<HTMLElement | null>(null);
const nigeria = countryByCode.get('NGA')!;
const total = computed(() => Array.from(countryByCode.values()).reduce((s, c) => s + c.dots, 0));

const stepup = useProgram('stepup-scholars');
const dynamerge = useProgram('dynamerge');
function status(p: ReturnType<typeof useProgram>) {
  if (!p.isStatusResolved.value) return null;
  if (p.isApplyOpen.value) return 'applications are open';
  return p.closedReason.value === 'upcoming' ? 'applications open soon' : 'closed for this cycle';
}

function setClause(n: number) {
  field.clause = n;
}

let ctx: gsap.Context | undefined;
onMounted(() => {
  field.clause = 1;
  if (!root.value) return;
  ctx = gsap.context(() => {
    gsap.utils.toArray<HTMLElement>('[data-clause]').forEach((el) => {
      const n = Number(el.dataset.clause);
      ScrollTrigger.create({
        trigger: el,
        start: 'top 60%',
        end: 'bottom 40%',
        onEnter: () => setClause(n),
        onEnterBack: () => setClause(n),
        onLeaveBack: () => setClause(Math.max(1, n - 1)),
      });
    });
  }, root.value);
});
onUnmounted(() => ctx?.revert());
</script>

<template>
  <div ref="root" class="home">
    <section class="clause" data-clause="1" :data-on="field.clause >= 1 || undefined">
      <h1 class="field-display">
        <button type="button" class="clause-text" @click="setClause(1)">
          Talent is evenly distributed across the continent.
        </button>
      </h1>
      <p class="field-lede">
        Each dot on the map is a million people, about {{ total.toLocaleString('en') }} in all.
        Every one is drawn the same, because talent comes with people, wherever they live.
      </p>
    </section>

    <section class="clause" data-clause="2" :data-on="field.clause >= 2 || undefined">
      <h2 class="field-display">
        <button type="button" class="clause-text" @click="setClause(2)">
          Opportunity, equipment, and mentorship are not.
        </button>
      </h2>
      <p class="field-lede">
        The amber halos count researchers for every million people. In Nigeria the latest figure is
        <span class="field-num">{{ nigeria.rd }}</span> ({{ nigeria.rdYear }}).
        <template v-if="WORLD_RD">
          The world's is
          <span class="field-num">{{ WORLD_RD.value.toLocaleString('en') }}</span> ({{
            WORLD_RD.year
          }}).
        </template>
      </p>
      <p class="field-meta">
        Source: UNESCO Institute for Statistics, via the World Bank. Latest year available for each
        country.
      </p>
    </section>

    <section class="clause" data-clause="3" :data-on="field.clause >= 3 || undefined">
      <h2 class="field-display">
        <button type="button" class="clause-text" @click="setClause(3)">
          We are here to balance the equation.
        </button>
      </h2>
      <p class="field-lede">
        STAIJA brings mentors, a stipend, and a real research question to students where they
        already live. Nobody has to move to a lab. A laptop is enough.
      </p>

      <ul class="programs">
        <li>
          <RouterLink to="/programs/stepup-scholars" class="field-row">
            <span class="field-row-title">StepUp Scholars</span>
            <span class="field-meta">
              Nigeria, ages 15 to 19, six months<template v-if="status(stepup)"
                >, {{ status(stepup) }}</template
              >.
            </span>
          </RouterLink>
        </li>
        <li>
          <RouterLink to="/programs/dynamerge" class="field-row">
            <span class="field-row-title">Dynamerge</span>
            <span class="field-meta">
              Any African country, ages 15 to 20, four weeks online<template
                v-if="status(dynamerge)"
                >, {{ status(dynamerge) }}</template
              >.
            </span>
          </RouterLink>
        </li>
      </ul>

      <p class="act">
        <RouterLink to="/find" class="field-action">Find your dot</RouterLink>
      </p>
      <p class="field-meta">
        Pick your country and age. The map shows where you are and which program takes you.
      </p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | home: the founding sentence */
.clause {
  min-height: 72svh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-block: 2rem;
}
.clause:first-child {
  min-height: calc(100svh - var(--f-frame-h) - 2rem);
}
.clause-text {
  all: unset;
  cursor: pointer;
  opacity: 0.5;
  transition: opacity 0.6s var(--f-ease);
}
.clause[data-on] .clause-text {
  opacity: 1;
}
.clause-text:hover {
  opacity: 0.75;
}
.clause-text:focus-visible {
  outline: 2px solid var(--f-stepup);
  outline-offset: 4px;
}
.programs {
  list-style: none;
  margin: 2rem 0 0;
  padding: 0;
  max-width: 34rem;
}
.programs li {
  border-top: 1px solid var(--f-line);
}
.programs li:last-child {
  border-bottom: 1px solid var(--f-line);
}
.act {
  margin: 2rem 0 0;
}

@media (max-width: 1023px) {
  .clause,
  .clause:first-child {
    min-height: 55svh;
  }
  .clause:last-child {
    min-height: auto;
  }
}
@media (prefers-reduced-motion: reduce) {
  .clause-text {
    opacity: 1;
    transition: none;
  }
}
</style>
