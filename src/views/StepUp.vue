<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { ScrollTrigger, useScheduleScroll } from '../components/programs/programMotion';
import ManuscriptSheet from '../components/programs/stepup/ManuscriptSheet.vue';
import { useProgram } from '../composables/useProgram';
import { field } from '../field/field';
import { trackApplyClick } from '../services/analytics';

// StepUp Scholars on the field. The camera holds Nigeria. As each month
// scrolls past, the field shows one cohort of 30 lighting up, then
// mentors' threads reaching them where they live; beside each month the
// manuscript a scholar leaves with reaches that month's state.
const SLUG = 'stepup-scholars' as const;
const { program, isApplyOpen, closedReason, isStatusResolved } = useProgram(SLUG);

const root = ref<HTMLElement | null>(null);
const { stage } = useScheduleScroll(root);
// One manuscript, held still: in the map stage on desktop, pinned above
// the months on phones. Each month animates it to that month's state.
const isDesktop = useMediaQuery('(min-width: 1024px)');
watch(stage, (s) => (field.stage = s), { immediate: true });
watch(program, () => nextTick(() => ScrollTrigger.refresh()));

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
  {
    q: 'Can I apply to both programs?',
    a: 'Yes, but you can only participate in one program per calendar year if accepted to both.',
  },
];
const FAQ_BY_STEP: Record<number, (typeof FAQS)[number]> = { 0: FAQS[0], 1: FAQS[1] };

// Visible text never carries an en dash: "Month 2–4" reads "Month 2 to 4".
const plain = (s: string) => s.replace(/\s*[–—]\s*/g, ' to ');
const facts = computed(() => program.value?.stats.map((s) => plain(s.value)).join(' | ') ?? '');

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
  <div v-if="program" ref="root" class="program">
    <header class="opening">
      <p class="field-meta">{{ statusLine }}</p>
      <h1 class="field-display">{{ program.name }}</h1>
      <p class="field-lede">
        Six months on one research question, from your own laptop, with a mentor and a monthly
        stipend. It ends with a manuscript sent to a youth science journal.
      </p>
      <p class="field-meta field-num">Nigeria | ages 15 to 19 | {{ facts }}</p>
      <p v-if="isStatusResolved" class="act">
        <RouterLink :to="ctaTarget" class="field-action" @click="onApply('program_hero')">
          {{ ctaLabel }}
        </RouterLink>
        <a href="#months" class="thread-link">See the six months</a>
      </p>
    </header>

    <Teleport defer to="#stage-slot" :disabled="!isDesktop">
      <div class="held" :class="{ 'is-staged': isDesktop }">
        <div class="held-page">
          <ManuscriptSheet :program="program" :stage="stage" />
        </div>
      </div>
    </Teleport>

    <section class="field-part">
      <h2 class="field-title">Before Month 1</h2>
      <ul class="reqs">
        <li v-for="req in program.eligibilityList" :key="req">{{ req }}</li>
      </ul>
    </section>

    <ol id="months" class="months">
      <li v-for="(step, i) in program.timeline" :key="i" data-step class="field-part month">
        <h2 class="field-title">{{ plain(step.date) }}</h2>
        <p class="field-lede">{{ step.desc }}</p>
        <p v-if="OUTPUTS[step.date]" class="output">{{ OUTPUTS[step.date] }}</p>
        <div v-if="FAQ_BY_STEP[i]" class="faq">
          <p class="faq-q">{{ FAQ_BY_STEP[i].q }}</p>
          <p class="faq-a">{{ FAQ_BY_STEP[i].a }}</p>
        </div>
      </li>
    </ol>

    <section class="field-part">
      <h2 class="field-title">Joining the next cohort</h2>
      <p v-if="isStatusResolved" class="act">
        <RouterLink :to="ctaTarget" class="field-action" @click="onApply('program_cta_banner')">
          {{ ctaLabel }}
        </RouterLink>
        <RouterLink to="/find" class="thread-link">Check with Find your dot</RouterLink>
      </p>
      <div v-for="faq in FAQS.slice(2)" :key="faq.q" class="faq">
        <p class="faq-q">{{ faq.q }}</p>
        <p class="faq-a">{{ faq.a }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | StepUp on the field */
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
.reqs {
  margin: 1rem 0 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 0.4rem;
  max-width: 34rem;
}
.months {
  list-style: none;
  margin: 0;
  padding: 0;
}
.month {
  min-height: 60svh;
}
.output {
  margin: 0.75rem 0 0;
  font-weight: 600;
  color: var(--f-stepup-text);
}
.faq {
  margin-top: 1.5rem;
  max-width: 30rem;
}
.faq-q {
  margin: 0;
  font-weight: 600;
}
.faq-a {
  margin: 0.2rem 0 0;
  color: var(--f-muted);
}
/* Phones: an unscaled pinned strip with the page scaled inside it, so
   the sticky offset and background stay in real pixels. */
.held {
  position: sticky;
  top: var(--f-frame-h);
  z-index: 5;
  margin: 1rem calc(-1 * var(--f-gutter)) 0;
  padding: 0.5rem var(--f-gutter) 0.75rem;
  background: var(--f-ground);
  border-bottom: 1px solid var(--f-line);
}
.held-page {
  width: 27rem;
  margin: 0 auto;
  zoom: 0.62;
}
@media (max-width: 480px) {
  .held-page {
    zoom: 0.5;
  }
}
/* Desktop: two columns, sized so the whole page fits the screen. */
.held.is-staged {
  position: static;
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
}
.held.is-staged .held-page {
  zoom: 1;
  width: max(26.5rem, min(100%, calc((100svh - var(--f-frame-h) - 7rem) * 0.95)));
}
@media (max-width: 1023px) {
  .month {
    min-height: 70svh;
  }
}
</style>
