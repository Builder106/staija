<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { gsap, ScrollTrigger } from '../components/programs/programMotion';
import { useProgram } from '../composables/useProgram';
import { field } from '../field/field';
import { GLOBE } from '../field/globe';

// The home sheet is About's founding sentence, one clause at a time.
// Each clause switches on one layer of the field: people, then the
// research stalks, then the threads. Scrolling a clause past the middle of
// the screen (or pressing it) advances the field.
const root = ref<HTMLElement | null>(null);
const byCode = (code: string) => GLOBE.countries.find((c) => c.code === code)!;
const nigeria = byCode('NGA');
const WORLD_RD = GLOBE.meta.worldRd;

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
        start: innerWidth < 1024 ? 'top 80%' : 'top 60%',
        end: innerWidth < 1024 ? 'bottom 70%' : 'bottom 40%',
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
      <p class="field-lede lede-intro" :data-intro="field.intro">
        Research mentorship for African students aged 15 to 20, wherever they live.
      </p>
    </section>

    <section class="clause" data-clause="2" :data-on="field.clause >= 2 || undefined">
      <h2 class="field-display">
        <button type="button" class="clause-text" @click="setClause(2)">
          Opportunity, equipment, and mentorship are not.
        </button>
      </h2>
      <p class="field-lede">
        Nigeria has <span class="field-num">{{ nigeria.rd }}</span> researchers for every million
        people. The world average is
        <span class="field-num">{{ WORLD_RD?.value.toLocaleString('en') }}</span>.
      </p>
      <p class="field-meta">Source: UNESCO, via the World Bank.</p>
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
        Pick your country and age. The globe turns to where you live and shows which program takes
        you.
      </p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | home: the founding sentence */
.clause {
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-block: 2rem;
}
.clause:first-child {
  min-height: calc(100svh - 8rem);
  justify-content: flex-start;
  padding-top: 10vh;
}
/* Entrance: the lede waits for the dye, then is pressed on like a
   block print as the students land. */
.lede-intro:not([data-intro='done']) {
  opacity: 0;
}
.lede-intro[data-intro='done'] {
  animation: stamp 0.45s cubic-bezier(0.3, 1.6, 0.6, 1) both;
}
@keyframes stamp {
  from {
    opacity: 0;
    translate: 0 -2px;
    scale: 1.03;
  }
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
.programs li + li {
  margin-top: 0.25rem;
}
.act {
  margin: 2rem 0 0;
}

@media (max-width: 1023px) {
  .clause,
  .clause:first-child {
    min-height: 55svh;
    padding-top: 0;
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
