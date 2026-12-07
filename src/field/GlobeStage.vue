<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import { usePermissions } from '../composables/usePermissions';
import { donationsEnabled } from '../config/features';
import { field } from './field';
import { countryFlag, FACES, Globe, GLOBE, type Pose } from './globe';

// The site's only navigation. Programs are pinned to the ground where
// their students live; every other place orbits the globe. The links are
// real, in reading order, and stay usable without WebGL.

const route = useRoute();
const { isAuthenticated } = useAuth();
const { isAdmin, isStaff, isMentor, isStudent, isAlumni } = usePermissions();
const account = computed(() => {
  if (!isAuthenticated.value) return { to: '/login', label: 'Sign in' };
  if (isAdmin.value) return { to: '/admin', label: 'Dashboard' };
  if (isStaff.value) return { to: '/staff', label: 'Dashboard' };
  if (isStudent.value) return { to: '/learn', label: 'Dashboard' };
  if (isAlumni.value) return { to: '/alumni', label: 'Dashboard' };
  if (isMentor.value) return { to: '/mentor', label: 'Dashboard' };
  return { to: '/applicant', label: 'Dashboard' };
});

const nga = GLOBE.countries.find((c) => c.code === 'NGA')!;
const ground = [
  {
    to: '/programs/stepup-scholars',
    label: 'StepUp Scholars',
    note: 'Nigeria',
    lon: nga.lon,
    lat: nga.lat - 4,
  },
  { to: '/programs/dynamerge', label: 'Dynamerge', note: 'any African country', lon: 24, lat: -3 },
];
const orbit = computed(() => {
  const list = [
    { to: '/find', label: 'Find your dot' },
    { to: '/about', label: 'About' },
    { to: '/events', label: 'Talks' },
    { to: '/blog', label: 'Stories' },
    { to: '/get-involved', label: 'Mentor with us' },
    { to: '/stay-connected', label: 'Stay connected' },
    ...(donationsEnabled ? [{ to: '/donate', label: 'Donate' }] : []),
    { to: '/press', label: 'Press' },
    { to: '/contact', label: 'Contact' },
    account.value,
  ];
  return list.map((p, i) => ({ ...p, angle: (i / list.length) * 360 }));
});

const canvas = ref<HTMLCanvasElement | null>(null);
const groundEls = ref<HTMLElement[]>([]);
const orbitEls = ref<HTMLElement[]>([]);
const faceEls = ref<HTMLElement[]>([]);
const figureEls = ref<HTMLElement[]>([]);
/** Students drop onto their dots once the globe has drawn. */
const arrived = ref(false);
// Illustrative students standing where students live. Who stands where
// is an illustration, not a record.
const figures = [
  { src: 'coat-gele-wave', lon: 3.6, lat: 7.2, size: 0.34 },
  { src: 'coat-braids', lon: -9, lat: 9, size: 0.34 },
  { src: 'coat-hijab-laptop', lon: 30.8, lat: 26.5, size: 0.34 },
  { src: 'coat-afro-notebook', lon: 39.5, lat: 9.5, size: 0.34 },
  { src: 'coat-glasses-sitting', rim: -24, size: 0.34 },
  { src: 'locs-laptop-sitting', rim: 26, size: 0.34 },
];
const faces = Array.from({ length: FACES }, (_, i) => `/avatars/portrait-${i}.png`);
const gl = ref(true);
const tip = ref<{ code: string; x: number; y: number } | null>(null);
let globe: Globe | null = null;

const tipCountry = computed(() => (tip.value ? globe?.countryOf(tip.value.code) : null));
function people(n: number | null) {
  if (n === null) return 'No population figure';
  return n >= 1e6
    ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million people`
    : `${n.toLocaleString('en')} people`;
}

/** Globe size on screen, from the room the text leaves it. */
function pose(): Pose {
  const w = innerWidth;
  const h = innerHeight;
  const desk = w >= 1024;
  const ch = desk ? h : h * 0.52;
  const fit = (r: number) => ch / 2 / (Math.tan(14 * (Math.PI / 180)) * r);
  const side = desk ? Math.min(h * 0.34, w * 0.215) : Math.min(w * 0.28, ch * 0.3);
  const base = {
    cx: desk ? 0.7 : 0.46,
    cy: desk ? 0.5 : 0.52,
    lift: 1,
    shell: 1,
    cohort: 0,
    threads: 0,
    faces: 0,
    mentorReach: 0,
    trackDots: 0,
    teams: 0,
    spin: 0,
  };
  const at = (k: number) => fit(side * k);
  const activeCode = field.visitor?.code ?? field.previewCountry;
  const c = activeCode ? GLOBE.countries.find((x) => x.code === activeCode) : null;
  switch (field.place) {
    case 'rest':
      if (field.clause <= 1) return { ...base, lon: 17, lat: 2, dist: at(1.05), lift: 0, shell: 0 };
      if (field.clause === 2) return { ...base, lon: 17, lat: 6, dist: at(1.0) };
      return { ...base, lon: nga.lon, lat: nga.lat, dist: at(1.15), cohort: 1, teams: 0 };
    case 'stepup':
      // Program pages show their own story only: cohort -> mentor threads -> portraits.
      if (field.stage <= 0)
        return {
          ...base,
          lon: nga.lon,
          lat: nga.lat,
          dist: at(1.24),
          cohort: 0.45,
          threads: 0,
          faces: 0,
          mentorReach: 0,
          lift: 0,
          shell: 0,
        };
      if (field.stage === 1)
        return {
          ...base,
          lon: nga.lon,
          lat: nga.lat,
          dist: at(1.28),
          cohort: 1,
          threads: 0.45,
          faces: 0.35,
          mentorReach: 0.45,
          lift: 0,
          shell: 0,
        };
      if (field.stage === 2)
        return {
          ...base,
          lon: nga.lon,
          lat: nga.lat,
          dist: at(1.3),
          cohort: 1,
          threads: 1,
          faces: 0.75,
          mentorReach: 1,
          lift: 0,
          shell: 0,
        };
      return {
        ...base,
        lon: nga.lon,
        lat: nga.lat,
        dist: at(1.32),
        cohort: 1,
        threads: 1,
        faces: 1,
        mentorReach: 1,
        lift: 0,
        shell: 0,
      };
    case 'dynamerge':
      if (field.stage <= 1)
        return {
          ...base,
          lon: 18,
          lat: 3,
          dist: at(1.12),
          trackDots: 0,
          teams: 0,
          lift: 0,
          shell: 0,
        };
      if (field.stage === 2)
        return {
          ...base,
          lon: 19,
          lat: 2,
          dist: at(1.15),
          trackDots: 1,
          teams: 0.22,
          lift: 0,
          shell: 0,
        };
      if (field.stage === 3)
        return {
          ...base,
          lon: 20,
          lat: 2,
          dist: at(1.16),
          trackDots: 0.85,
          teams: 1,
          lift: 0,
          shell: 0,
        };
      return {
        ...base,
        lon: 18,
        lat: 4,
        dist: at(1.18),
        trackDots: 0.55,
        teams: 1,
        lift: 0,
        shell: 0,
        spin: 0.4,
      };
    case 'find':
      return c
        ? { ...base, lon: c.lon, lat: c.lat, dist: at(1.28), lift: 0.35, shell: 0.35 }
        : { ...base, lon: 17, lat: 4, dist: at(1.08), lift: 0.35, shell: 0.35 };
    case 'involved':
      return {
        ...base,
        lon: 20,
        lat: 7,
        dist: at(1.02),
        cohort: 0,
        mentorReach: 1,
        threads: 0,
        faces: 0,
        lift: 0.35,
        shell: 0.35,
      };
    case 'talks':
      return { ...base, lon: 15, lat: -1, dist: at(0.98), lift: 0.45, shell: 0.5, spin: 0.7 };
    case 'stories':
      return { ...base, lon: 19, lat: 6, dist: at(0.96), lift: 0.35, shell: 0.35, spin: 0.5 };
    case 'index':
      return { ...base, lon: 16, lat: 3, dist: at(0.92), lift: 0.9, shell: 0.9 };
    case 'about':
      return { ...base, lon: 16, lat: 5, dist: at(1.0) };
    case 'lost':
      return { ...base, lon: 17 + 180, lat: -10, dist: at(0.8), lift: 0, shell: 0, spin: 4 };
    default:
      return { ...base, lon: 16, lat: 4, dist: at(0.96), lift: 0.4, shell: 0.4, spin: 0.4 };
  }
}

function place() {
  globe?.setPlaces([
    ...groundEls.value.map((el, i) => ({
      el,
      kind: 'ground' as const,
      lon: ground[i].lon,
      lat: ground[i].lat,
    })),
    ...orbitEls.value.map((el, i) => ({ el, kind: 'orbit' as const, angle: orbit.value[i].angle })),
  ]);
}

onMounted(() => {
  if (!canvas.value) return;
  try {
    globe = new Globe(canvas.value, pose());
  } catch {
    gl.value = false;
    return;
  }
  globe.onHover = (code, x, y) => {
    tip.value = code ? { code, x, y } : null;
    globe?.setFocus(code ?? field.visitor?.code ?? field.previewCountry ?? null);
  };
  globe.onSelect = (code) => {
    if (field.place === 'find') field.previewCountry = code;
  };
  globe.setStill(field.still);
  place();
  globe.setFaces(faceEls.value);
  globe.setFigures(
    figureEls.value.map((el, i) => ({ el, ...figures[i] })),
    arrived.value,
  );
  globe.setFiguresState(arrived.value, away.value);
  if (field.intro === 'done') setTimeout(() => (arrived.value = true), 500);
  addEventListener('resize', onResize);
});
function onResize() {
  globe?.go(pose(), 0.6);
}
onUnmounted(() => {
  removeEventListener('resize', onResize);
  globe?.destroy();
});

const away = computed(
  () => field.place !== 'rest' && field.place !== 'about' && field.place !== 'involved',
);
watch([arrived, away], ([on, off]) => {
  globe?.setFiguresState(on, off);
});

watch(
  () => [field.place, field.clause, field.stage, field.visitor?.code, field.previewCountry],
  () => {
    const fast = field.place === 'stepup' || field.place === 'dynamerge';
    globe?.go(pose(), fast ? 1.15 : 2.1);
    globe?.setFocus(field.visitor?.code ?? field.previewCountry ?? null);
    if (field.place === 'find' && field.visitor) {
      const c = GLOBE.countries.find((x) => x.code === field.visitor!.code);
      globe?.setBeacon(c?.lon ?? null, c?.lat ?? null);
    } else {
      globe?.setBeacon(null, null);
    }
  },
);
watch(
  () => field.intro,
  (step) => {
    if (step === 'dots') globe?.ripple(1.1);
    if (step === 'done') arrived.value = true;
  },
);
watch(
  () => field.track,
  (t) => globe?.setTrack(t),
);
watch(orbit, () => requestAnimationFrame(place));

const hereIs = (to: string) => route.path === to || route.path.startsWith(`${to}/`);

// A place holds still while it is pointed at or focused, so it can be clicked.
function aim(i: number) {
  globe?.setHotPlace(i);
  globe?.hold(true);
}
function release() {
  globe?.setHotPlace(-1);
  globe?.hold(false);
}
watch(
  () => field.still,
  (on) => globe?.setStill(on),
);
watch(gl, (on) => (field.globeOn = on), { immediate: true });
</script>

<template>
  <div class="globe" :class="{ 'no-gl': !gl }" :data-intro="field.intro">
    <canvas ref="canvas" class="globe-canvas" aria-hidden="true" />

    <div
      class="figures"
      :data-away="away || undefined"
      aria-hidden="true"
      :data-on="arrived || undefined"
    >
      <span
        v-for="(f, i) in figures"
        :key="f.src"
        :ref="(el) => el && (figureEls[i] = el as HTMLElement)"
        class="figure"
        :data-rim="f.rim !== undefined || undefined"
        :style="{ '--i': i }"
      >
        <span class="spot" />
        <img v-if="!gl" :src="`/people/${f.src}.webp`" alt="" class="figure-art" />
      </span>
    </div>

    <div class="faces" aria-hidden="true" :data-off="field.place === 'rest' || undefined">
      <img
        v-for="(src, i) in faces"
        :key="src"
        :ref="(el) => el && (faceEls[i] = el as HTMLElement)"
        :src="src"
        alt=""
        class="face"
        :style="{ '--i': i }"
        width="64"
        height="64"
        loading="lazy"
      />
    </div>

    <nav class="places" aria-label="Places">
      <RouterLink
        v-for="(p, i) in ground"
        :key="p.to"
        :ref="(c) => c && (groundEls[i] = (c as { $el: HTMLElement }).$el)"
        :to="p.to"
        class="place place-ground"
        :data-quiet="
          (field.place === 'stepup' && p.to.includes('dynamerge')) ||
          (field.place === 'dynamerge' && p.to.includes('stepup')) ||
          undefined
        "
        :aria-current="hereIs(p.to) ? 'page' : undefined"
        @pointerenter="aim(-1)"
        @pointerleave="release"
        @focus="aim(-1)"
        @blur="release"
      >
        <span class="place-name">{{ p.label }}</span>
        <span class="place-note">{{ p.note }}</span>
      </RouterLink>
      <RouterLink
        v-for="(p, i) in orbit"
        :key="p.to"
        :ref="(c) => c && (orbitEls[i] = (c as { $el: HTMLElement }).$el)"
        :to="p.to"
        class="place place-orbit"
        :aria-current="hereIs(p.to) ? 'page' : undefined"
        @pointerenter="aim(ground.length + i)"
        @pointerleave="release"
        @focus="aim(ground.length + i)"
        @blur="release"
      >
        <span class="place-name">{{ p.label }}</span>
      </RouterLink>
    </nav>

    <p
      v-if="tip && tipCountry"
      class="tip"
      :style="{ translate: `${tip.x}px ${tip.y}px` }"
      role="status"
    >
      <strong>{{ countryFlag(tipCountry.code) }} {{ tipCountry.name }}</strong>
      <span>{{ people(tipCountry.pop) }}</span>
      <span>{{
        tipCountry.rd === null
          ? 'No research figure since 2012'
          : `${tipCountry.rd.toLocaleString('en')} researchers per million (${tipCountry.rdYear})`
      }}</span>
    </p>
  </div>
</template>

<style scoped>
/* design-system: DESIGN.md 2026-11-30 | the globe and its places */
.globe {
  position: fixed;
  inset: 0;
  z-index: 1;
}
/* Entrance: the globe waits under the cloth, then fades in as the last
   undyed circle closes; labels land with the students. */
.globe[data-intro='cloth'] .globe-canvas,
.globe[data-intro='dye'] .globe-canvas {
  opacity: 0;
}
.globe:not([data-intro='done']) .places {
  opacity: 0;
}
.places {
  transition: opacity 0.8s var(--f-ease) 0.3s;
}
.globe-canvas {
  transition: opacity 0.6s var(--f-ease);
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: pan-y;
  cursor: grab;
}
.globe-canvas:active {
  cursor: grabbing;
}
.figures {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition: opacity 0.6s var(--f-ease);
}
/* The students stand on the home and About globes; program pages give
   the stage to the cohort and its threads. */
.figures[data-away] {
  opacity: 0;
}
/* A student on the globe. The wrapper sits on the foot point (the engine
   sets translate, rotate and an em size); the art hangs up from it. */
.figure {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  transform-origin: 0 0;
  transition: opacity 0.5s var(--f-ease);
}
/* Their spot on the ground: a contact shadow inside a mustard ring, the
   same mustard as every thread on the globe. */
.spot {
  position: absolute;
  left: -2.1em;
  top: -0.55em;
  width: 4.2em;
  height: 1.1em;
  border-radius: 50%;
  border: 0.12em solid #ffcf4a;
  background: radial-gradient(
    closest-side,
    rgb(12 5 34 / 0.65),
    rgb(12 5 34 / 0.15) 70%,
    transparent
  );
  box-shadow: 0 0 0.6em rgb(255 207 74 / 0.35);
}
.figure[data-rim] .spot {
  display: none;
}
/* Lit by the same violet key light as the globe, from its upper left,
   and breathing slowly at rest. */
.figure-art {
  position: absolute;
  left: 0;
  bottom: 0.1em;
  height: 10em;
  width: auto;
  max-width: none;
  translate: -50% 0;
  transform-origin: 50% 100%;
  filter: drop-shadow(-0.08em -0.05em 0 rgb(190 165 255 / 0.7))
    drop-shadow(0.15em 0.35em 0.35em rgb(10 4 30 / 0.55));
  animation: breathe 4.8s ease-in-out infinite;
  animation-delay: calc(var(--i) * -0.8s);
}
/* Arrival: each student drops onto their dot in turn. */
.figure-art,
.spot {
  transition:
    opacity 0.6s var(--f-ease),
    translate 0.9s cubic-bezier(0.34, 1.4, 0.64, 1);
  transition-delay: calc(var(--i) * 140ms);
}
.figures:not([data-on]) .figure-art {
  opacity: 0;
  translate: -50% -1.5em;
}
.figures:not([data-on]) .spot {
  opacity: 0;
}
.faces[data-off] {
  display: none;
}
@keyframes breathe {
  50% {
    scale: 1.012 1.022;
  }
}
.faces {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
/* Portraits in the same flat style as the people they stand for, held in
   an adire-dotted mustard ring. */
.face {
  position: absolute;
  left: 0;
  top: 0;
  width: clamp(2.6rem, 2rem + 2vw, 4rem);
  height: auto;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 50%;
  border: 3px solid #ffcf4a;
  outline: 2px dotted #ffcf4a;
  outline-offset: 3px;
  background: #f3e3cf;
  transform: translate(-50%, -50%);
  opacity: 0;
  will-change: transform, opacity;
}
.places {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.place {
  position: absolute;
  left: 0;
  top: 0;
  display: grid;
  padding: 0.35rem 0.6rem;
  pointer-events: auto;
  color: var(--f-ink);
  text-decoration: none;
  white-space: nowrap;
  transition:
    opacity 0.5s var(--f-ease),
    color 0.3s var(--f-ease);
}
.place-orbit {
  transform: translate(0.5rem, -50%);
  text-shadow: 0 0 0.5rem var(--f-ground);
  font-size: 0.9375rem;
  font-weight: 500;
}
.place-ground {
  transform: translate(0.75rem, -50%);
  text-shadow:
    0 0 0.6rem var(--f-ground),
    0 0 0.2rem var(--f-ground);
  font-family: var(--f-display);
  font-size: clamp(1.1rem, 0.9rem + 0.6vw, 1.45rem);
  line-height: 1.1;
}
.place-note {
  font-family: var(--f-text);
  font-size: 0.8125rem;
  color: var(--f-muted);
}
.place-name {
  background: linear-gradient(var(--f-stepup), var(--f-stepup)) left bottom / 0% 2px no-repeat;
  padding-bottom: 2px;
  transition: background-size 0.45s var(--f-ease);
}
.place:hover .place-name,
.place:focus-visible .place-name,
.place[aria-current='page'] .place-name {
  background-size: 100% 2px;
}
.place:hover,
.place:focus-visible {
  color: var(--f-stepup-text);
}
.place[data-behind='true'] {
  opacity: 0.32;
}
.place[data-behind='true']:hover,
.place[data-behind='true']:focus-visible {
  opacity: 1;
}
.place-ground[data-quiet] {
  opacity: 0;
  pointer-events: none;
}

.tip {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 5;
  display: grid;
  gap: 0.1rem;
  margin: 0;
  padding: 0.5rem 0.75rem;
  transform: translate(1rem, -110%);
  pointer-events: none;
  background: var(--f-ground);
  color: var(--f-ink);
  font-size: 0.8125rem;
  line-height: 1.35;
}
.tip strong {
  font-family: var(--f-display);
  font-weight: 400;
  font-size: 1rem;
}

/* Without WebGL the places are a plain list beside the text. */
.no-gl {
  position: static;
}
.no-gl .globe-canvas {
  display: none;
}
.no-gl .places {
  position: static;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  padding: 1rem var(--f-gutter);
}
.no-gl .place {
  position: static;
  transform: none;
}

/* Phones: the globe is a window over the top of the screen and the text
   scrolls up beneath it. */
@media (max-width: 1023px) {
  .globe:not(.no-gl) {
    bottom: auto;
    height: 52svh;
    z-index: 5;
    background: linear-gradient(var(--f-ground) 88%, transparent);
  }
  .place-orbit {
    font-size: 0.8125rem;
  }
  .place-ground {
    font-size: 1.05rem;
  }
}
</style>
