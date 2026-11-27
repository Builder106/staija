<script setup lang="ts">
import { computed, nextTick, watch } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { usePermissions } from '../composables/usePermissions';
import { field, type Place } from './field';
import './field.css';
import FieldLegend from './FieldLegend.vue';
import FieldMark from './FieldMark.vue';
import FieldStage from './FieldStage.vue';

// Every public page is a place on one field. The field stays mounted while
// the route changes; each route renders as a sheet beside it and names its
// place in `meta.field`. There is no navbar: the places on the field, the
// margin, Find your dot and the Index are the way around, and the legend
// at the end of each sheet holds the key, the sources and everything else.

interface FieldMeta {
  place: Place;
  /** "You are here", in the field's own words. */
  here: string;
}

const route = useRoute();
const meta = computed<FieldMeta>(
  () => (route.meta.field as FieldMeta | undefined) ?? { place: 'legend', here: 'STAIJA' },
);

const { isAuthenticated } = useAuth();
const { isAdmin, isStaff, isMentor, isStudent, isAlumni } = usePermissions();
const dashboardPath = computed(() => {
  if (isAdmin.value) return '/admin';
  if (isStaff.value) return '/staff';
  if (isStudent.value) return '/learn';
  if (isAlumni.value) return '/alumni';
  if (isMentor.value) return '/mentor';
  return '/applicant';
});

watch(
  () => meta.value.place,
  (place) => {
    field.place = place;
    field.stage = 0;
    field.track = null;
    if (place !== 'rest') field.clause = 3;
    if (place !== 'find') field.visitor = null;
  },
  { immediate: true },
);

// Moving between places keeps the field and starts the sheet at its top,
// with focus on the sheet so keyboard and screen-reader users land there.
watch(
  () => route.path,
  (_to, from) => {
    if (from === undefined) return;
    nextTick(() => document.getElementById('sheet')?.focus({ preventScroll: true }));
  },
);

// The field fills the stage where it is the subject; elsewhere it is a
// smaller locator above the sheet on phones.
const fieldLed = computed(() =>
  ['rest', 'find', 'stepup', 'dynamerge', 'lost', 'about'].includes(meta.value.place),
);

const caption = computed(() => {
  switch (meta.value.place) {
    case 'rest':
      return field.clause >= 3
        ? 'Threads show how mentors reach students; which dots they reach is an illustration.'
        : field.clause === 2
          ? 'Amber halos: researchers per million people in each country. No halo means no figure since 2012.'
          : null;
    case 'about':
    case 'index':
    case 'legend':
    case 'find':
      return 'Amber halos: researchers per million people. No halo means no figure since 2012.';
    case 'stepup':
      return 'One cohort is 30 scholars in Nigeria. Which dots, and which mentors, is an illustration.';
    case 'dynamerge':
      return 'Students from any African country can apply. Tracks and teams shown are an illustration.';
    case 'talks':
    case 'stories':
    case 'involved':
      return 'Threads from the margin are an illustration of reach, not records.';
    default:
      return null;
  }
});
</script>

<template>
  <div class="field-site" :data-place="meta.place" :data-led="fieldLed || undefined">
    <a href="#sheet" class="skip-link">Skip to content</a>

    <header class="frame">
      <RouterLink to="/" class="wordmark" aria-label="STAIJA, the whole field">
        <FieldMark class="wordmark-mark" />
        <span>STAIJA</span>
      </RouterLink>
      <p class="here"><span class="sr-only">You are here: </span>{{ meta.here }}</p>
      <nav aria-label="Field" class="frame-nav">
        <RouterLink to="/find" class="thread-link">Find your dot</RouterLink>
        <RouterLink to="/index" class="thread-link">Index</RouterLink>
        <RouterLink v-if="isAuthenticated" :to="dashboardPath" class="thread-link frame-account">
          Dashboard
        </RouterLink>
        <RouterLink v-else to="/login" class="thread-link frame-account">Sign in</RouterLink>
      </nav>
    </header>

    <div class="field-grid">
      <aside class="stage" aria-label="The field: one dot for every million people in Africa">
        <div class="stage-map">
          <FieldStage />
          <div id="stage-slot" class="stage-slot" />
        </div>
        <p class="stage-caption">
          <span class="caption-key"
            >One dot for every million people, placed at random inside each country.</span
          >
          <span v-if="caption" class="caption-place">{{ caption }}</span>
        </p>
      </aside>

      <main id="sheet" class="sheet" tabindex="-1">
        <RouterView />
        <FieldLegend />
      </main>
    </div>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | the field's frame and stage */
.field-site {
  min-height: 100svh;
}
.skip-link {
  position: absolute;
  left: var(--f-gutter);
  top: -4rem;
  z-index: 60;
  padding: 0.6rem 1rem;
  background: var(--f-ink);
  color: var(--f-ground);
  font-weight: 600;
  text-decoration: none;
}
.skip-link:focus {
  top: 0.75rem;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.frame {
  position: sticky;
  top: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 1.5rem;
  height: var(--f-frame-h);
  padding-inline: var(--f-gutter);
  background: var(--f-ground);
}
.wordmark {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--f-ink);
  text-decoration: none;
  font-family: var(--f-display);
  font-size: 1.45rem;
  letter-spacing: 0.01em;
}
.wordmark-mark {
  width: 2rem;
  height: 2rem;
  transition: rotate 0.6s var(--f-ease);
}
.wordmark:hover .wordmark-mark,
.wordmark:focus-visible .wordmark-mark {
  rotate: -12deg;
}
.here {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--f-muted);
}
.frame-nav {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 1.5rem;
  font-weight: 500;
}

.sheet {
  padding: 0 var(--f-gutter) 0;
  outline: none;
  min-width: 0;
}
.stage {
  padding-inline: var(--f-gutter);
}
.stage-map {
  position: relative;
  height: 100%;
}
.stage-slot:empty {
  display: none;
}
.stage-slot {
  position: absolute;
  left: 0;
  top: 50%;
  translate: 0 -50%;
  width: min(56%, 38rem);
  z-index: 3;
}
.stage-caption {
  display: grid;
  margin: 0.5rem 0 0;
  font-size: 0.8125rem;
  line-height: 1.4;
  color: var(--f-muted);
}

/* Phones: the field comes first. Where it carries the page it holds the
   top of the screen while the sheet scrolls under it. */
@media (max-width: 1023px) {
  .here,
  .frame-account {
    display: none;
  }
  .frame {
    gap: 1rem;
  }
  .frame-nav {
    gap: 1rem;
    font-size: 0.9375rem;
  }
  .stage {
    padding-bottom: 0.75rem;
    background: var(--f-ground);
  }
  .stage-map {
    height: 30svh;
  }
  [data-led] .stage {
    position: sticky;
    top: var(--f-frame-h);
    z-index: 20;
    border-bottom: 1px solid var(--f-line);
  }
  [data-led] .stage-map {
    height: 34svh;
  }
  /* StepUp holds its manuscript instead of the map on phones. */
  [data-place='stepup'] .stage {
    position: static;
    border-bottom: 0;
  }
  .stage-caption {
    font-size: 0.75rem;
  }
  /* The key is in the legend; under a held map, only the place's own
     caption shows. */
  [data-led] .caption-key {
    display: none;
  }
}

@media (max-width: 380px) {
  .frame-nav {
    gap: 0.75rem;
    font-size: 0.875rem;
  }
  .wordmark {
    font-size: 1.25rem;
  }
}

/* Desktop: the sheet hangs from the left; the field holds the right of the
   screen while the sheet scrolls. */
@media (min-width: 1024px) {
  .field-grid {
    display: grid;
    grid-template-columns: minmax(24rem, 5fr) 7fr;
    column-gap: clamp(1.5rem, 1rem + 2vw, 3.5rem);
    padding-inline: var(--f-gutter);
  }
  .sheet,
  .stage {
    padding-inline: 0;
  }
  .sheet {
    grid-column: 1;
    grid-row: 1;
  }
  .stage {
    grid-column: 2;
    grid-row: 1;
    position: sticky;
    top: var(--f-frame-h);
    align-self: start;
    height: calc(100svh - var(--f-frame-h));
    display: flex;
    flex-direction: column;
    padding-bottom: 1rem;
  }
  .stage-map {
    flex: 1;
    min-height: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wordmark-mark {
    transition: none;
  }
}
</style>
