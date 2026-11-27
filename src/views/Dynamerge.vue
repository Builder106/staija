<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { TRACKS } from '../components/programs/dynamerge/tracks';
import { ScrollTrigger, useScheduleScroll } from '../components/programs/programMotion';
import { useProgram } from '../composables/useProgram';
import { field } from '../field/field';
import { trackApplyClick } from '../services/analytics';
import { ProgramService } from '../services/programService';

// Dynamerge on the field. The camera holds the whole continent. Week 1
// lights every dot (any African country can apply), Week 2 tints them by
// track (the buttons filter), Week 3 links cross-border teams, and Week 4
// draws every team to demo day, held online in the margin.
const SLUG = 'dynamerge' as const;
const { program, programDoc, applicationStatus, isApplyOpen, closedReason, isStatusResolved } =
  useProgram(SLUG);

const root = ref<HTMLElement | null>(null);
const { stage } = useScheduleScroll(root);
watch(stage, (s) => (field.stage = s), { immediate: true });
watch(program, () => nextTick(() => ScrollTrigger.refresh()));

const applyDeadline = computed<string | null>(() => {
  if (applicationStatus.value !== 'open') return null;
  const end = programDoc.value?.dates?.applicationEnd;
  return end ? ProgramService.formatDate(end) : null;
});
const facts = computed(() => program.value?.stats.map((s) => s.value).join(' | ') ?? '');

// Timeline entries arrive as "Kicker: rest of sentence."
function splitStep(desc: string): { kicker: string | null; body: string } {
  const idx = desc.indexOf(':');
  if (idx === -1 || idx > 24) return { kicker: null, body: desc };
  const body = desc.slice(idx + 1).trim();
  return { kicker: desc.slice(0, idx), body: body.charAt(0).toUpperCase() + body.slice(1) };
}

const FAQS = {
  cost: {
    q: 'How much does Dynamerge cost?',
    a: 'Nothing. The bootcamp is fully funded, and applying is completely free.',
  },
  internet: {
    q: 'What if my internet connection is unreliable?',
    a: "Data stipends are available based on need, so connectivity should never be the reason you don't apply.",
  },
  code: {
    q: 'Do I have to know how to code already?',
    a: 'No. Week one starts at foundations: an introduction to programming and data analysis.',
  },
  both: {
    q: 'Can I apply to both programs?',
    a: 'Yes, but you can only participate in one program per calendar year if accepted to both.',
  },
};
const FAQ_BY_STEP: Record<number, { q: string; a: string }[]> = {
  0: [FAQS.code, FAQS.internet],
};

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
  if (isApplyOpen.value) trackApplyClick({ program: 'dynamerge', source });
}
function toggleTrack(i: number) {
  field.track = field.track === i ? null : i;
}
</script>

<template>
  <div v-if="program" ref="root" class="program">
    <header class="opening">
      <p class="field-meta">{{ statusLine }}</p>
      <h1 class="field-display">{{ program.name }}</h1>
      <p class="field-lede">
        Four weeks online with students from across Africa. You learn the foundations, pick a track,
        build with a team from other countries, and present on demo day.
      </p>
      <p class="field-meta field-num">Ages 15 to 20 | {{ facts }}</p>
      <p v-if="isStatusResolved" class="act">
        <RouterLink :to="ctaTarget" class="field-action" @click="onApply('program_hero')">
          {{ ctaLabel }}
        </RouterLink>
        <a href="#weeks" class="thread-link">See the four weeks</a>
      </p>
      <p v-if="applyDeadline" class="field-meta">Apply by {{ applyDeadline }}.</p>
      <div class="faq">
        <p class="faq-q">{{ FAQS.cost.q }}</p>
        <p class="faq-a">{{ FAQS.cost.a }}</p>
      </div>
    </header>

    <ol id="weeks" class="weeks">
      <li v-for="(step, i) in program.timeline" :key="i" data-step class="field-part week">
        <h2 class="field-title">
          {{ step.date
          }}<template v-if="splitStep(step.desc).kicker"
            >: {{ splitStep(step.desc).kicker }}</template
          >
        </h2>
        <p class="field-lede">{{ splitStep(step.desc).body }}</p>

        <div v-if="i === 1" class="tracks">
          <div class="track-buttons" role="group" aria-label="Show one track on the map">
            <button
              v-for="(track, t) in TRACKS"
              :key="track.name"
              type="button"
              class="track"
              :aria-pressed="field.track === t"
              @click="toggleTrack(t)"
            >
              <span
                class="swatch"
                :style="{ background: `var(--f-track-${t})` }"
                aria-hidden="true"
              />
              {{ track.name }}
            </button>
          </div>
          <p
            v-for="(track, t) in TRACKS"
            v-show="field.track === null || field.track === t"
            :key="track.name"
            class="field-body"
          >
            <strong>{{ track.name }}.</strong> {{ track.copy }}
          </p>
        </div>

        <div v-for="faq in FAQ_BY_STEP[i] ?? []" :key="faq.q" class="faq">
          <p class="faq-q">{{ faq.q }}</p>
          <p class="faq-a">{{ faq.a }}</p>
        </div>
      </li>
    </ol>

    <section class="field-part">
      <h2 class="field-title">Who can join the next cohort</h2>
      <ul class="reqs">
        <li v-for="req in program.eligibilityList" :key="req">{{ req }}</li>
      </ul>
      <p v-if="isStatusResolved" class="act">
        <RouterLink :to="ctaTarget" class="field-action" @click="onApply('program_cta_banner')">
          {{ ctaLabel }}
        </RouterLink>
        <RouterLink to="/find" class="thread-link">Check with Find your dot</RouterLink>
      </p>
      <div class="faq">
        <p class="faq-q">{{ FAQS.both.q }}</p>
        <p class="faq-a">{{ FAQS.both.a }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | Dynamerge on the field */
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
.weeks {
  list-style: none;
  margin: 0;
  padding: 0;
}
.week {
  min-height: 70svh;
}
.tracks {
  margin-top: 1.5rem;
}
.track-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.track {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.5rem;
  padding: 0.4rem 0.85rem;
  border: 1.5px solid var(--f-line);
  background: transparent;
  color: var(--f-ink);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.3s var(--f-ease),
    translate 0.3s var(--f-ease);
}
.track:hover {
  border-color: var(--f-ink);
  translate: 0 -2px;
}
.track[aria-pressed='true'] {
  border-color: var(--f-ink);
  background: var(--f-ink);
  color: var(--f-ground);
}
.swatch {
  width: 0.7rem;
  height: 0.7rem;
  border-radius: 50%;
}
.reqs {
  margin: 1rem 0 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 0.4rem;
  max-width: 34rem;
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
@media (max-width: 1023px) {
  .week {
    min-height: 45svh;
  }
}
@media (prefers-reduced-motion: reduce) {
  .track {
    transition: none;
  }
}
</style>
