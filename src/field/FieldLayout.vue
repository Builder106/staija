<script setup lang="ts">
import { gsap } from 'gsap';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { field, type Place } from './field';
import './field.css';
import GlobeStage from './GlobeStage.vue';

// Every public page is a place on one globe. The globe stays mounted while
// the route changes; each route names its place in `meta.field` and its
// text is set straight over the space. There is no navbar, sheet or
// footer: programs are pinned to the ground, other places orbit, and the
// Index (top right) lists everything with the sources.

interface FieldMeta {
  place: Place;
  /** "You are here", in the field's own words. */
  here: string;
}

const route = useRoute();
const meta = computed<FieldMeta>(
  () => (route.meta.field as FieldMeta | undefined) ?? { place: 'legend', here: 'STAIJA' },
);

watch(
  () => meta.value.place,
  (place) => {
    field.place = place;
    field.stage = 0;
    field.track = null;
    if (place !== 'rest') field.clause = 3;
    if (place !== 'find') field.visitor = null;
    field.previewCountry = null;
  },
  { immediate: true },
);

// Entrance, once per visit, home only: the page starts as undyed adire
// cloth with the headline as the wax resist. Violet dye floods in from
// the edges and runs around the letters; the last undyed circle becomes
// the globe's sea, the dots ripple out from Nigeria, then the rest
// arrives. Reduced motion and every later visit skip straight to the end.
const SEEN = 'staija-intro-seen';
function seen() {
  try {
    return sessionStorage.getItem(SEEN) === '1';
  } catch {
    return true;
  }
}
if (location.pathname === '/' && !seen()) {
  field.intro = 'cloth';
}
const cloth = ref<HTMLElement | null>(null);
onMounted(() => {
  const el = cloth.value;
  if (field.intro === 'done' || !el) return;
  const desk = innerWidth >= 1024;
  const cx = desk ? innerWidth * 0.7 : innerWidth * 0.5;
  const cy = desk ? innerHeight * 0.5 : innerHeight * 0.27;
  const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 80;
  const globeR = desk ? Math.min(innerHeight * 0.34, innerWidth * 0.215) : innerWidth * 0.28;
  gsap.set(el, { '--cx': `${cx}px`, '--cy': `${cy}px`, '--r': `${far}px` });
  gsap
    .timeline()
    .call(() => void (field.intro = 'dye'), [], 0.6)
    .to(el, { '--r': `${globeR}px`, duration: 0.9, ease: 'power2.in' }, 0.6)
    .call(() => void (field.intro = 'dots'), [], 1.45)
    .to(el, { '--r': '0px', opacity: 0, duration: 0.5, ease: 'power2.in' }, 1.5)
    .call(
      () => {
        field.intro = 'done';
        try {
          sessionStorage.setItem(SEEN, '1');
        } catch {
          /* a blocked store only means the entrance may play again */
        }
      },
      [],
      2.55,
    );
});

// Moving between places keeps the field and starts the sheet at its top,
// with focus on the sheet so keyboard and screen-reader users land there.
watch(
  () => route.path,
  (_to, from) => {
    if (from === undefined) return;
    nextTick(() => document.getElementById('sheet')?.focus({ preventScroll: true }));
  },
);
</script>

<template>
  <div class="field-site" :data-place="meta.place" :data-intro="field.intro">
    <a href="#sheet" class="skip-link">Skip to content</a>

    <GlobeStage />

    <div v-if="field.intro !== 'done'" class="cloth" aria-hidden="true">
      <div ref="cloth" class="cloth-weave" />
      <svg width="0" height="0" class="cloth-defs">
        <filter id="dye-edge" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="3" seed="7" />
          <feDisplacementMap
            in="SourceGraphic"
            scale="90"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
    </div>

    <header class="corners">
      <RouterLink to="/" class="corner corner-home" aria-label="STAIJA, the whole Earth"
        >STAIJA</RouterLink
      >
      <div class="corner-tools">
        <button
          v-if="field.globeOn"
          type="button"
          class="corner corner-hold"
          :aria-label="field.still ? 'Let the globe turn' : 'Pause the globe'"
          :title="field.still ? 'Let the globe turn' : 'Pause the globe'"
          @click="field.still = !field.still"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path v-if="field.still" d="M5 3l12 7-12 7z" />
            <path v-else d="M4 3h4v14H4zM12 3h4v14h-4z" />
          </svg>
        </button>
        <RouterLink to="/index" class="corner corner-index">Index</RouterLink>
      </div>
    </header>

    <main id="sheet" class="sheet" tabindex="-1" :aria-label="meta.here">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
/* design-system: DESIGN.md 2026-11-30 | no frame: text in space */
.field-site {
  position: relative;
  min-height: 100svh;
}
/* The undyed cloth: pale ground printed with the adire tile in wax
   lines. The weave is cut to a circle that the dye closes in on; the
   ragged edge comes from the turbulence filter on its parent. */
.cloth {
  position: fixed;
  inset: -5%;
  z-index: 3;
  pointer-events: none;
  filter: url(#dye-edge);
}
.cloth-weave {
  position: absolute;
  inset: 0;
  background:
    url('./adire.svg') 0 0 / 240px 240px,
    #ece5f8;
  background-blend-mode: soft-light;
  mask-image: radial-gradient(
    circle at calc(var(--cx) + 5vw) calc(var(--cy) + 5vh),
    #000 var(--r),
    transparent calc(var(--r) + 1px)
  );
}
.cloth-defs {
  position: absolute;
}
/* Everything but the headline waits for the dye. */
.field-site:not([data-intro='done']) .corner {
  opacity: 0;
}
.corner {
  transition:
    opacity 0.6s var(--f-ease),
    background-size 0.45s var(--f-ease);
}
.skip-link {
  position: fixed;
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

.corner {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 1rem);
  z-index: 10;
  color: var(--f-ink);
  text-decoration: none;
  background: linear-gradient(var(--f-stepup), var(--f-stepup)) left bottom / 0% 2px no-repeat;
  padding-bottom: 2px;
}
.corner:hover,
.corner:focus-visible,
.corner[aria-current='page'] {
  background-size: 100% 2px;
}
.corner-home {
  left: var(--f-gutter);
  font-family: var(--f-display);
  font-size: 1.35rem;
  line-height: 1;
}
/* The pause button and Index share the top right corner. */
.corner-tools {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 1rem);
  right: var(--f-gutter);
  z-index: 10;
  display: flex;
  align-items: baseline;
  gap: 1.5rem;
}
.corner-tools .corner {
  position: static;
}
.corner-index,
.corner-hold {
  font-weight: 500;
}
.corner-hold {
  align-self: center;
  display: grid;
  place-items: center;
  padding: 4px;
  border: 0;
  background-color: transparent;
  font-family: inherit;
  font-size: inherit;
  cursor: pointer;
}

/* The text scrolls over the space. A scrim on its side keeps it readable
   where the globe or a stalk passes behind. */
.sheet {
  position: relative;
  z-index: 4;
  outline: none;
  pointer-events: none;
  padding: clamp(5rem, 4rem + 6vh, 8rem) var(--f-gutter) 30vh;
}
.sheet > :deep(*) {
  pointer-events: auto;
}
.field-site::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: linear-gradient(
    90deg,
    var(--f-ground) 0%,
    color-mix(in srgb, var(--f-ground) 88%, transparent) 30%,
    color-mix(in srgb, var(--f-ground) 45%, transparent) 44%,
    transparent 58%
  );
}

@media (min-width: 1024px) {
  .sheet {
    width: min(40rem, 46vw);
  }
}

/* Phones: the globe holds the top of the screen; the text rises over it
   on solid ground. */
@media (max-width: 1023px) {
  .field-site::before {
    display: none;
  }
  .sheet {
    margin-top: 52svh;
    padding-top: 1.5rem;
    min-height: 48svh;
  }
}
</style>
