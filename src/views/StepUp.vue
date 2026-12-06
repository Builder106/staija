<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { ScrollTrigger, gsap } from '../components/programs/programMotion';
import ManuscriptSheet from '../components/programs/stepup/ManuscriptSheet.vue';
import { useProgram } from '../composables/useProgram';
import { field } from '../field/field';
import { trackApplyClick } from '../services/analytics';

// StepUp Scholars on the field. The six months are one pinned scene in the
// sheet: the month text and the manuscript stay in place while scrolling
// advances them. Each step slides its text in, writes its section of the
// manuscript, and moves the field on the right (the cohort lights up,
// then mentors' threads reach them where they live).
const SLUG = 'stepup-scholars' as const;
const { program, isApplyOpen, closedReason, isStatusResolved } = useProgram(SLUG);

// Visible text never carries an en dash: "Month 2–4" reads "Month 2 to 4".
const plain = (s: string) => s.replace(/\s*[–—]\s*/g, ' to ');

// What each phase leaves behind. Month 1's outcome is not stated until
// STAIJA confirms it.
const OUTPUTS: Record<string, string> = {
  'Month 2–4': 'You finish with an original dataset.',
  'Month 5': 'You finish with a drafted abstract.',
  'Month 6': 'You finish with a submitted manuscript.',
};
const FAQS = [
  {
    q: 'Do I need prior research experience?',
    a: 'Not at all. We are looking for curiosity and a willingness to learn.',
  },
  {
    q: 'How does the stipend work?',
    a: 'Accepted students receive a monthly stipend to cover internet, transportation, and basic needs during the program.',
  },
  { q: 'Is there an application fee?', a: 'No, applying to STAIJA programs is completely free.' },
];

// Step 0 is the blank page before Month 1; steps 1 on are the timeline.
const steps = computed(() => [
  { label: 'Before', title: 'Before Month 1', text: '', output: '' },
  ...(program.value?.timeline ?? []).map((t) => ({
    label: plain(t.date).replace('Month ', ''),
    title: plain(t.date),
    text: t.desc,
    output: OUTPUTS[t.date] ?? '',
  })),
]);

const scene = ref<HTMLElement | null>(null);
const stage = ref(0);
watch(stage, (s) => (field.stage = s), { immediate: true });

let trigger: ScrollTrigger | undefined;
function build() {
  trigger?.kill();
  if (!scene.value) return;
  trigger = ScrollTrigger.create({
    trigger: scene.value,
    start: 'top top',
    end: 'bottom bottom',
    invalidateOnRefresh: true,
    onUpdate: (self) => {
      const n = steps.value.length;
      stage.value = Math.min(n - 1, Math.floor(self.progress * n));
    },
  });
}
onMounted(() => nextTick(build));
onUnmounted(() => trigger?.kill());
watch(program, () => nextTick(() => ScrollTrigger.refresh()));

// The markers jump to the middle of a step's stretch of scroll.
function goTo(i: number) {
  if (!trigger) return;
  const n = steps.value.length;
  const y = trigger.start + ((trigger.end - trigger.start) * (i + 0.5)) / n;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.killTweensOf(window);
  window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
}

// The facts a student needs, as one plain sentence instead of a list.
const facts = computed(() => {
  const v = (program.value?.stats ?? []).map((s) => plain(s.value));
  const [cohort, months, stipend] = v;
  if (!cohort) return '';
  return `For students aged 15 to 19 in Nigeria. ${cohort} a cohort, ${months}, paid ${(stipend ?? '').replace(' / mo', ' a month')}.`;
});
const statusLine = computed(() => {
  if (!isStatusResolved.value) return '';
  if (isApplyOpen.value) return 'Applications are open.';
  return closedReason.value === 'upcoming'
    ? 'Applications open soon.'
    : 'Applications are closed for this cycle.';
});
const ctaLabel = computed(() => {
  if (isApplyOpen.value) return 'Apply now';
  return closedReason.value === 'upcoming'
    ? 'Get notified when applications open'
    : 'Hear about the next cycle';
});
const ctaTarget = computed(() =>
  isApplyOpen.value
    ? `/apply/${SLUG}`
    : `/stay-connected?from=${SLUG}&reason=${closedReason.value}`,
);
function onApply(source: string) {
  if (isApplyOpen.value) trackApplyClick({ program: 'stepup', source });
}
</script>

<template>
  <div v-if="program" class="program">
    <header class="opening">
      <p class="field-meta">{{ statusLine }}</p>
      <h1 class="field-display">{{ program.name }}</h1>
      <p class="field-lede">
        Six months on one research question, from your own laptop, with a mentor and a monthly
        stipend. It ends with a manuscript sent to a youth science journal.
      </p>
      <p class="field-meta field-num">{{ facts }}</p>
      <p v-if="isStatusResolved" class="act">
        <RouterLink :to="ctaTarget" class="field-action" @click="onApply('program_hero')">
          {{ ctaLabel }}
        </RouterLink>
        <a href="#months" class="thread-link">See the six months</a>
      </p>
    </header>

    <section
      id="months"
      ref="scene"
      class="scene"
      :style="{ '--steps': steps.length }"
      aria-label="The six months"
    >
      <div class="pin">
        <ol class="markers" aria-label="Jump to a month">
          <li v-for="(s, i) in steps" :key="s.title">
            <button
              type="button"
              class="marker"
              :aria-current="stage === i ? 'step' : undefined"
              :class="{ 'is-past': i < stage }"
              @click="goTo(i)"
            >
              {{ s.label }}
            </button>
          </li>
        </ol>

        <div class="steps" aria-live="polite">
          <div
            v-for="(s, i) in steps"
            :key="s.title"
            class="step"
            :class="{ 'is-on': stage === i, 'is-past': i < stage }"
            :aria-hidden="stage !== i"
          >
            <h2 class="field-title">{{ s.title }}</h2>
            <template v-if="i === 0">
              <ul class="reqs">
                <li v-for="req in program.eligibilityList" :key="req">{{ req }}</li>
              </ul>
            </template>
            <template v-else>
              <p class="step-text">{{ s.text }}</p>
              <p v-if="s.output" class="output">{{ s.output }}</p>
            </template>
          </div>
        </div>

        <div class="paper">
          <ManuscriptSheet :program="program" :stage="stage" />
        </div>
      </div>
    </section>

    <section class="field-part">
      <h2 class="field-title">Joining the next cohort</h2>
      <p v-if="isStatusResolved" class="act">
        <RouterLink :to="ctaTarget" class="field-action" @click="onApply('program_cta_banner')">
          {{ ctaLabel }}
        </RouterLink>
        <RouterLink to="/find" class="thread-link">Check with Find your dot</RouterLink>
      </p>
      <div v-for="faq in FAQS" :key="faq.q" class="faq">
        <p class="faq-q">{{ faq.q }}</p>
        <p class="faq-a">{{ faq.a }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | StepUp: one pinned scene */
.opening {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.opening .field-display {
  margin-top: 0.4rem;
}
.act {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 1.75rem 0 0;
}

/* The scene is tall so each step gets a stretch of scroll; its contents
   stay pinned under the frame the whole way through. */
.scene {
  position: relative;
  height: calc(var(--steps) * 70svh + 100svh);
  margin-top: clamp(2.5rem, 2rem + 3vh, 4rem);
}
.pin {
  position: sticky;
  top: 3.5rem;
  height: calc(100svh - 3.5rem);
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.5rem 0 1rem;
}

.markers {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  gap: 0.35rem;
}
/* The months are beads on one mustard thread. */
.markers::before {
  content: '';
  position: absolute;
  left: 0.45rem;
  right: 0;
  top: 0.95rem;
  height: 2px;
  background: linear-gradient(
    90deg,
    var(--f-stepup),
    color-mix(in oklab, var(--f-stepup) 25%, transparent)
  );
}
.markers li {
  flex: 1;
}
.marker {
  position: relative;
  width: 100%;
  min-height: 2.75rem;
  padding: 1.6rem 0 0.25rem;
  border: 0;
  background: none;
  color: var(--f-muted);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.4s var(--f-ease),
    color 0.4s var(--f-ease);
}
.marker::before {
  content: '';
  position: absolute;
  left: 0.1rem;
  top: 0.6rem;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
  border: 2px solid var(--f-stepup);
  background: var(--f-ground);
  transition:
    background 0.4s var(--f-ease),
    scale 0.4s var(--f-ease);
}
.marker.is-past::before {
  background: color-mix(in oklab, var(--f-stepup) 55%, var(--f-ground));
}
.marker[aria-current='step'] {
  color: var(--f-ink);
}
.marker[aria-current='step']::before {
  background: var(--f-stepup);
  scale: 1.35;
  box-shadow: 0 0 0.8rem rgb(255 207 74 / 0.6);
}
.marker:hover {
  color: var(--f-ink);
}

/* Steps share one grid cell so the container sizes to the tallest step
   and never collides with the manuscript below. */
.steps {
  display: grid;
  flex: none;
}
.step {
  grid-area: 1 / 1;
  opacity: 0;
  translate: 0 1.25rem;
  pointer-events: none;
  transition:
    opacity 0.45s var(--f-ease),
    translate 0.6s var(--f-ease);
}
.step.is-past {
  translate: 0 -1.25rem;
}
.step.is-on {
  opacity: 1;
  translate: 0 0;
  pointer-events: auto;
}
.step-text {
  margin-top: 0.45rem;
  font-size: 1.0625rem;
  line-height: 1.48;
}
.output {
  margin-top: 0.4rem;
  font-weight: 600;
  color: var(--f-stepup-text);
}
.reqs {
  margin: 0.45rem 0 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 0.15rem;
  font-size: 0.9375rem;
}

/* The manuscript fills what is left of the pinned column. */
.paper {
  flex: 1;
  min-height: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  container-type: size;
  padding-top: 0.35rem;
}
.paper > * {
  width: min(100cqw, calc(100cqh / 1.16));
}
@media (max-width: 1023px) {
  .paper > * {
    width: 27rem;
    zoom: 0.55;
  }
}

.faq {
  margin-top: 1.5rem;
  max-width: 30rem;
}
.faq-q {
  font-weight: 600;
}
.faq-a {
  margin-top: 0.2rem;
  color: var(--f-muted);
}
@media (prefers-reduced-motion: reduce) {
  .step,
  .marker {
    transition: none;
  }
}
</style>
