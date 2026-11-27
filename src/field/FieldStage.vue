<script setup lang="ts">
import { gsap } from 'gsap';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  ANCHORS,
  COUNTRIES,
  DOTS,
  DOT_TRACK,
  MARGIN_REACH,
  STEPUP_COHORT,
  TEAMS,
  VIEW_H,
  VIEW_W,
  WORLD_RD,
  countryByCode,
  field,
  formatPeople,
  researchLine,
  type Country,
} from './field';

// The field's one renderer. Every visual that carries the concept reads
// from `field` (place, clause, stage, track, visitor) through the numbers
// in `anim`, so the camera, layers and threads always agree. One GSAP
// ticker draws; it only draws when something changed, and pauses while
// the stage is off screen. Under reduced motion every change is instant
// and nothing idles.

const props = withDefaults(defineProps<{ rail?: boolean }>(), { rail: true });

const router = useRouter();
const stage = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const stepupLabel = ref<HTMLElement | null>(null);
const dynLabel = ref<HTMLElement | null>(null);
const youLabel = ref<HTMLElement | null>(null);
const tip = ref<{ x: number; y: number; c: Country } | null>(null);

// Margin places: the people around the field. Threads start here.
const MARGIN = [
  { key: 'talks', label: 'Talks', to: '/events', y: 0.26 },
  { key: 'stories', label: 'Stories', to: '/blog', y: 0.44 },
  { key: 'involved', label: 'Mentors and partners', to: '/get-involved', y: 0.62 },
] as const;
const DEMO_Y = 0.84;

const anim = {
  cx: VIEW_W / 2,
  cy: VIEW_H / 2,
  zoom: 1,
  halo: 0,
  margin: 0,
  marginOne: 0,
  cohort: 0,
  mentor: 0,
  dynLit: 0,
  dynTrack: 0,
  dynTeams: 0,
  dynDemo: 0,
  visitor: 0,
  lost: 0,
};
type Anim = typeof anim;

// Program labels show where the whole field is in view.
const labelsOn = computed(
  () => ['rest', 'about', 'index', 'legend', 'find'].includes(field.place) && !field.visitor,
);

let ctx: CanvasRenderingContext2D | null = null;
let haloCanvas: HTMLCanvasElement | null = null;
let W = 0;
let H = 0;
let dpr = 1;
let dirty = true;
let visible = true;
let reduced = false;
let colors: Record<string, string> = {};
const land = COUNTRIES.map((c) => new Path2D(c.path));
const kindles: { dot: number; k: number }[] = [];
let idleCall: gsap.core.Tween | null = null;

const railW = () => (props.rail && W >= 640 ? Math.min(150, W * 0.16) : 0);
const scale0 = () => Math.min(((W - railW()) * 0.94) / VIEW_W, (H * 0.94) / VIEW_H);
function toScreen(x: number, y: number): [number, number] {
  const s = scale0() * anim.zoom;
  return [(W - railW()) / 2 + (x - anim.cx) * s, H / 2 + (y - anim.cy) * s];
}
const marginPoint = (y: number): [number, number] =>
  railW() ? [W - railW() + 14, H * y] : [W + 24, H * y];

// A colour at zero alpha, so a gradient fades in its own hue, not grey.
function transparentOf(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (d) => d + d) : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0)`;
}

function readColors() {
  if (!stage.value) return;
  const css = getComputedStyle(stage.value);
  const get = (n: string) => css.getPropertyValue(n).trim();
  colors = {
    ink: get('--f-ink'),
    land: get('--f-land'),
    halo: get('--f-halo'),
    stepup: get('--f-stepup'),
    dyn: get('--f-dyn'),
    t0: get('--f-track-0'),
    t1: get('--f-track-1'),
    t2: get('--f-track-2'),
    line: get('--f-line'),
    ground: get('--f-ground'),
  };
  dirty = true;
}

function resize() {
  if (!stage.value || !canvas.value) return;
  const rect = stage.value.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = rect.width;
  H = rect.height;
  for (const c of [canvas.value, haloCanvas]) {
    if (!c) continue;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
  }
  canvas.value.style.width = `${W}px`;
  canvas.value.style.height = `${H}px`;
  dirty = true;
}

// ---------- targets per place ----------

function cameraFor(code: string, cap = 4): Pick<Anim, 'cx' | 'cy' | 'zoom'> {
  const c = countryByCode.get(code);
  if (!c) return { cx: VIEW_W / 2, cy: VIEW_H / 2, zoom: 1 };
  const zoom = Math.max(1.4, Math.min(cap, Math.sqrt(250000 / Math.max(c.area, 1)) * 0.62));
  return { cx: c.cx, cy: c.cy, zoom };
}

function targets(): Anim {
  const p = field.place;
  const t: Anim = {
    cx: VIEW_W / 2,
    cy: VIEW_H / 2,
    zoom: 1,
    halo: 0,
    margin: 0,
    marginOne: 0,
    cohort: 0,
    mentor: 0,
    dynLit: 0,
    dynTrack: 0,
    dynTeams: 0,
    dynDemo: 0,
    visitor: 0,
    lost: 0,
  };
  if (p === 'rest') {
    t.halo = field.clause >= 2 ? 1 : 0;
    t.margin = field.clause >= 3 ? 1 : 0;
  } else if (p === 'about' || p === 'index' || p === 'legend') {
    t.halo = 1;
  } else if (p === 'stepup') {
    Object.assign(t, cameraFor('NGA', 3.2));
    // The manuscript is held over the left of the stage on desktop, so
    // the camera puts Nigeria in the space to its right.
    if (window.matchMedia('(min-width: 1024px)').matches) {
      t.cx -= ((W - railW()) * 0.22) / (scale0() * t.zoom);
    }
    t.halo = 0.6;
    t.cohort = field.stage >= 1 ? 1 : 0;
    t.mentor = field.stage >= 2 ? 1 : 0;
  } else if (p === 'dynamerge') {
    t.dynLit = field.stage >= 1 ? 1 : 0;
    t.dynTrack = field.stage >= 2 ? 1 : 0;
    t.dynTeams = field.stage >= 3 ? 1 : 0;
    t.dynDemo = field.stage >= 4 ? 1 : 0;
  } else if (p === 'find') {
    t.halo = 1;
    if (field.visitor) {
      Object.assign(t, cameraFor(field.visitor.code));
      t.visitor = 1;
    }
  } else if (p === 'talks' || p === 'stories' || p === 'involved') {
    t.marginOne = 1;
  } else if (p === 'lost') {
    t.lost = 1;
  }
  return t;
}

function retarget() {
  const t = targets();
  gsap.to(anim, {
    ...t,
    duration: reduced ? 0 : 1.1,
    ease: 'power2.inOut',
    overwrite: true,
    onUpdate: () => {
      dirty = true;
    },
  });
  dirty = true;
}

// ---------- drawing ----------

function dotRadius() {
  return Math.max(1.15, Math.min(6, 2.4 * scale0() * Math.pow(anim.zoom, 0.6)));
}

function drawThread(a: [number, number], b: [number, number], t: number, bend = 0.18) {
  if (t <= 0) return;
  const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * bend;
  const my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend;
  const n = 18;
  const end = Math.max(1, Math.round(n * Math.min(1, t)));
  ctx!.beginPath();
  ctx!.moveTo(a[0], a[1]);
  for (let i = 1; i <= end; i++) {
    const u = i / n;
    const x = (1 - u) ** 2 * a[0] + 2 * (1 - u) * u * mx + u ** 2 * b[0];
    const y = (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * my + u ** 2 * b[1];
    ctx!.lineTo(x, y);
  }
  ctx!.stroke();
}
// Staggered progress for thread i of n, from one shared 0..1 value.
const stagger = (p: number, i: number, n: number) =>
  Math.max(0, Math.min(1, p * 1.6 - (i / Math.max(n, 1)) * 0.6));

function dotsPath(indices: Iterable<number>, r: number) {
  const path = new Path2D();
  for (const i of indices) {
    const [x, y] = toScreen(DOTS[i][0], DOTS[i][1]);
    if (x < -r || y < -r || x > W + r || y > H + r) continue;
    path.moveTo(x + r, y);
    path.arc(x, y, r, 0, Math.PI * 2);
  }
  return path;
}

function draw() {
  if (!ctx || !canvas.value) return;
  const c = ctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const s = scale0() * anim.zoom;
  const r = dotRadius();
  const all = DOTS.map((_, i) => i);

  // Land: a faint shape so the continent reads even where few people live.
  c.save();
  c.translate((W - railW()) / 2 - anim.cx * s, H / 2 - anim.cy * s);
  c.scale(s, s);
  c.fillStyle = colors.land;
  for (const p of land) c.fill(p);
  if (field.hover) {
    const hi = COUNTRIES.findIndex((k) => k.code === field.hover);
    if (hi >= 0) c.fill(land[hi]);
  }
  c.restore();

  // Opportunity: a halo per dot, sized by its country's researchers per
  // million against the world figure. Drawn opaque off screen, then laid
  // down at low alpha so overlapping halos merge into one wash.
  if (anim.halo > 0.01 && haloCanvas && WORLD_RD) {
    const h = haloCanvas.getContext('2d')!;
    h.setTransform(dpr, 0, 0, dpr, 0, 0);
    h.clearRect(0, 0, W, H);
    h.fillStyle = colors.halo;
    const world = WORLD_RD.value;
    const path = new Path2D();
    DOTS.forEach(([x, y, ci]) => {
      const rd = COUNTRIES[ci].rd;
      if (rd === null) return;
      const rr = r * Math.sqrt(1 + (8 * rd) / world);
      const [sx, sy] = toScreen(x, y);
      path.moveTo(sx + rr, sy);
      path.arc(sx, sy, rr, 0, Math.PI * 2);
    });
    h.fill(path);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 0.32 * anim.halo;
    c.drawImage(haloCanvas, 0, 0);
    c.restore();
  }

  // People: every dot, always fully drawn. Never dimmed.
  c.fillStyle = colors.ink;
  c.fill(dotsPath(all, r));

  // Dynamerge: open to every country, then tracks, teams, demo day.
  if (anim.dynLit > 0.01) {
    c.globalAlpha = anim.dynLit * (1 - anim.dynTrack);
    c.fillStyle = colors.dyn;
    c.fill(dotsPath(all, r));
    c.globalAlpha = 1;
  }
  if (anim.dynTrack > 0.01) {
    [colors.t0, colors.t1, colors.t2].forEach((col, t) => {
      if (field.track !== null && field.track !== t) return;
      c.globalAlpha = anim.dynTrack;
      c.fillStyle = col;
      c.fill(
        dotsPath(
          all.filter((i) => DOT_TRACK[i] === t),
          r,
        ),
      );
    });
    c.globalAlpha = 1;
  }
  if (anim.dynTeams > 0.01) {
    c.strokeStyle = colors.ink;
    c.lineWidth = 1.2;
    TEAMS.forEach((team, ti) => {
      const k = stagger(anim.dynTeams, ti, TEAMS.length);
      if (k <= 0) return;
      c.globalAlpha = k;
      c.beginPath();
      team.forEach((d, j) => {
        const [x, y] = toScreen(DOTS[d][0], DOTS[d][1]);
        if (j) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
      c.closePath();
      c.stroke();
      c.fillStyle = colors.dyn;
      c.fill(dotsPath(team, r * 1.7));
    });
    c.globalAlpha = 1;
  }
  // The margin is not part of the map: cover any dots the camera pushed
  // under it, with a short fade so the edge reads as the map's edge.
  if (railW()) {
    const x0 = W - railW();
    const fade = c.createLinearGradient(x0 - 28, 0, x0, 0);
    fade.addColorStop(0, transparentOf(colors.ground));
    fade.addColorStop(1, colors.ground);
    c.fillStyle = fade;
    c.fillRect(x0 - 28, 0, 28, H);
    c.fillStyle = colors.ground;
    c.fillRect(x0, 0, railW(), H);
  }

  // Program labels sit in open ocean with a leader to their place.
  if (labelsOn.value) {
    const nga = countryByCode.get('NGA')!;
    const [ax, ay] = toScreen(ANCHORS.stepup[0], ANCHORS.stepup[1]);
    const [nx, ny] = toScreen(nga.cx, nga.cy);
    c.strokeStyle = colors.stepup;
    c.lineWidth = 1.25;
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(nx, ny);
    c.stroke();
    c.beginPath();
    c.arc(nx, ny, 3.5, 0, Math.PI * 2);
    c.stroke();
  }

  if (anim.dynDemo > 0.01) {
    const demo = marginPoint(DEMO_Y);
    c.strokeStyle = colors.dyn;
    c.lineWidth = 1.1;
    TEAMS.forEach((team, ti) => {
      const mx = team.reduce((a, d) => a + DOTS[d][0], 0) / team.length;
      const my = team.reduce((a, d) => a + DOTS[d][1], 0) / team.length;
      drawThread(toScreen(mx, my), demo, stagger(anim.dynDemo, ti, TEAMS.length), 0.12);
    });
    c.fillStyle = colors.dyn;
    c.beginPath();
    c.arc(demo[0], demo[1], 5 * anim.dynDemo, 0, Math.PI * 2);
    c.fill();
  }

  // StepUp: one cohort of 30 in Nigeria, then mentors' threads into them.
  if (anim.cohort > 0.01) {
    c.globalAlpha = anim.cohort;
    c.fillStyle = colors.stepup;
    c.fill(dotsPath(STEPUP_COHORT, r * 1.6));
    c.globalAlpha = 1;
  }
  if (anim.mentor > 0.01) {
    c.strokeStyle = colors.stepup;
    c.lineWidth = 1;
    STEPUP_COHORT.forEach((d, i) => {
      const from = marginPoint(MARGIN[i % MARGIN.length].y);
      drawThread(from, toScreen(DOTS[d][0], DOTS[d][1]), stagger(anim.mentor, i, 30));
    });
  }

  // The margin reaching in: mentors, Talks, Stories.
  const marginT = Math.max(anim.margin, anim.marginOne);
  if (marginT > 0.01) {
    c.strokeStyle = colors.stepup;
    c.lineWidth = 1;
    MARGIN_REACH.forEach((d, i) => {
      const m = MARGIN[i % MARGIN.length];
      const k = anim.marginOne > anim.margin && m.key !== field.place ? 0 : marginT;
      drawThread(
        marginPoint(m.y),
        toScreen(DOTS[d][0], DOTS[d][1]),
        stagger(k, i, MARGIN_REACH.length),
      );
    });
  }

  // Margin points themselves.
  if (railW()) {
    for (const m of MARGIN) {
      const [x, y] = marginPoint(m.y);
      const here = field.place === m.key;
      c.beginPath();
      c.arc(x, y, here ? 6 : 4.5, 0, Math.PI * 2);
      c.fillStyle = here ? colors.stepup : colors.ground;
      c.fill();
      c.strokeStyle = colors.stepup;
      c.lineWidth = 1.5;
      c.stroke();
    }
  }

  // The visitor's own dot.
  if (anim.visitor > 0.01 && field.visitor) {
    const [x, y] = toScreen(DOTS[field.visitor.dot][0], DOTS[field.visitor.dot][1]);
    c.globalAlpha = anim.visitor;
    c.strokeStyle = colors.stepup;
    c.lineWidth = 1.5;
    drawThread(marginPoint(MARGIN[2].y), [x, y], anim.visitor);
    c.fillStyle = colors.stepup;
    c.beginPath();
    c.arc(x, y, r * 2.4, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(x, y, r * 2.4 + 6 * anim.visitor, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
  }

  // 404: one dot off the coast with a loose thread.
  if (anim.lost > 0.01) {
    const [x, y] = toScreen(150, 560);
    c.globalAlpha = anim.lost;
    c.strokeStyle = colors.ink;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 1; i <= 40; i++) {
      const u = i / 40;
      c.lineTo(x + u * 90 * anim.lost, y + Math.sin(u * 9) * 10 + u * 30);
    }
    c.stroke();
    c.fillStyle = colors.stepup;
    c.beginPath();
    c.arc(x, y, r * 2, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }

  // Idle: a dot somewhere kindles and settles. Every dot is a million
  // people, so a uniform pick is a pick weighted by population.
  for (const k of kindles) {
    if (k.k <= 0.01) continue;
    const [x, y] = toScreen(DOTS[k.dot][0], DOTS[k.dot][1]);
    c.globalAlpha = k.k;
    c.fillStyle = colors.stepup;
    c.beginPath();
    c.arc(x, y, r * (1 + 0.9 * k.k), 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }

  placeLabels();
}

function placeLabels() {
  if (stepupLabel.value) {
    const [x, y] = toScreen(ANCHORS.stepup[0], ANCHORS.stepup[1]);
    stepupLabel.value.style.translate = `${x}px ${y}px`;
  }
  if (dynLabel.value) {
    const [x, y] = toScreen(ANCHORS.dynamerge[0], ANCHORS.dynamerge[1]);
    dynLabel.value.style.translate = `${x}px ${y}px`;
  }
  if (youLabel.value && field.visitor) {
    const [x, y] = toScreen(DOTS[field.visitor.dot][0], DOTS[field.visitor.dot][1]);
    youLabel.value.style.translate = `${x}px ${y}px`;
  }
}

function tick() {
  if (!visible || !dirty) return;
  dirty = false;
  draw();
}

function kindleNext() {
  if (reduced) return;
  const dot = Math.floor(Math.random() * DOTS.length);
  const k = { dot, k: 0 };
  kindles.push(k);
  gsap
    .timeline({
      onUpdate: () => {
        dirty = true;
      },
      onComplete: () => {
        kindles.splice(kindles.indexOf(k), 1);
        dirty = true;
      },
    })
    .to(k, { k: 1, duration: 0.35, ease: 'power3.out' })
    .to(k, { k: 0, duration: 1.4, ease: 'power2.inOut' });
  idleCall = gsap.delayedCall(2 + Math.random() * 2, kindleNext);
}

// ---------- pointer ----------

function nearestCountry(px: number, py: number): Country | null {
  let best = -1;
  let bestD = 14 * 14;
  DOTS.forEach(([x, y], i) => {
    const [sx, sy] = toScreen(x, y);
    const d = (sx - px) ** 2 + (sy - py) ** 2;
    if (d < bestD) [best, bestD] = [i, d];
  });
  return best < 0 ? null : COUNTRIES[DOTS[best][2]];
}
function onMove(e: PointerEvent) {
  if (e.pointerType === 'touch' || !stage.value) return;
  const rect = stage.value.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const c = nearestCountry(x, y);
  if (field.hover !== (c?.code ?? null)) {
    field.hover = c?.code ?? null;
    dirty = true;
  }
  tip.value = c ? { x, y, c } : null;
}
function onLeave() {
  field.hover = null;
  tip.value = null;
  dirty = true;
}
function onClick(e: MouseEvent) {
  if (!stage.value) return;
  const rect = stage.value.getBoundingClientRect();
  const c = nearestCountry(e.clientX - rect.left, e.clientY - rect.top);
  if (c) router.push({ path: '/find', query: { country: c.code } });
}

// ---------- lifecycle ----------

let ro: ResizeObserver | null = null;
let io: IntersectionObserver | null = null;
let mo: MutationObserver | null = null;
let motionQuery: MediaQueryList | null = null;
let schemeQuery: MediaQueryList | null = null;
const onMotion = () => {
  reduced = !!motionQuery?.matches;
  idleCall?.kill();
  if (!reduced) idleCall = gsap.delayedCall(1.5, kindleNext);
};

onMounted(() => {
  if (!canvas.value || !stage.value) return;
  ctx = canvas.value.getContext('2d');
  haloCanvas = document.createElement('canvas');
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  reduced = motionQuery.matches;
  motionQuery.addEventListener('change', onMotion);
  schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  schemeQuery.addEventListener('change', readColors);
  mo = new MutationObserver(readColors);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  ro = new ResizeObserver(resize);
  ro.observe(stage.value);
  io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    dirty = true;
  });
  io.observe(stage.value);
  readColors();
  resize();
  Object.assign(anim, targets());
  gsap.ticker.add(tick);
  onMotion();
});

onUnmounted(() => {
  gsap.ticker.remove(tick);
  gsap.killTweensOf(anim);
  idleCall?.kill();
  ro?.disconnect();
  io?.disconnect();
  mo?.disconnect();
  motionQuery?.removeEventListener('change', onMotion);
  schemeQuery?.removeEventListener('change', readColors);
});

watch(
  () => [field.place, field.clause, field.stage, field.visitor?.dot] as const,
  () => retarget(),
);
watch(
  () => field.track,
  () => {
    dirty = true;
  },
);

watch(
  () => labelsOn.value,
  () => {
    dirty = true;
  },
);
</script>

<template>
  <div
    ref="stage"
    class="field-stage"
    @pointermove="onMove"
    @pointerleave="onLeave"
    @click="onClick"
  >
    <canvas ref="canvas" class="field-canvas" aria-hidden="true" />

    <div v-show="labelsOn" ref="stepupLabel" class="anchor">
      <RouterLink to="/programs/stepup-scholars" class="place place-stepup" @click.stop>
        <span class="place-name">StepUp Scholars</span>
        <span class="place-where">in Nigeria</span>
      </RouterLink>
    </div>
    <div v-show="labelsOn" ref="dynLabel" class="anchor">
      <RouterLink to="/programs/dynamerge" class="place place-dynamerge" @click.stop>
        <span class="place-name">Dynamerge</span>
        <span class="place-where">from any country</span>
      </RouterLink>
    </div>

    <p v-if="field.visitor && field.place === 'find'" ref="youLabel" class="you" aria-hidden="true">
      You
    </p>

    <nav v-if="rail" class="rail" aria-label="Around the field">
      <RouterLink
        v-for="m in MARGIN"
        :key="m.key"
        :to="m.to"
        class="rail-link"
        :style="{ top: `${m.y * 100}%` }"
        :aria-current="field.place === m.key ? 'page' : undefined"
        @click.stop
      >
        {{ m.label }}
      </RouterLink>
      <p
        v-if="field.place === 'dynamerge' && field.stage >= 4"
        class="rail-link rail-note"
        :style="{ top: `${DEMO_Y * 100}%` }"
      >
        Demo day, online
      </p>
    </nav>

    <div
      v-if="tip"
      class="tip"
      :style="{ translate: `${tip.x}px ${tip.y}px` }"
      role="status"
      aria-live="off"
    >
      <p class="tip-name">{{ tip.c.name }}</p>
      <p class="tip-line">
        {{
          tip.c.pop === null
            ? 'Under one million people'
            : `${formatPeople(tip.c.pop)} people (${tip.c.popYear})`
        }}
      </p>
      <p class="tip-line">{{ researchLine(tip.c) }}</p>
    </div>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | the field renderer */
.field-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: crosshair;
}
.field-canvas {
  position: absolute;
  inset: 0;
  display: block;
}
.anchor {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}
.place {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  width: max-content;
  flex-direction: column;
  padding: 0.3rem 0.55rem 0.4rem;
  background: color-mix(in oklab, var(--f-ground) 86%, transparent);
  color: var(--f-ink);
  text-decoration: none;
  line-height: 1.15;
  cursor: pointer;
  transition: translate 0.4s var(--f-ease);
}
.place-stepup {
  transform: translate(-96%, -0.2rem);
  align-items: flex-end;
  text-align: right;
}
.place-dynamerge {
  transform: translate(-50%, -50%);
}
.place:hover,
.place:focus-visible {
  translate: 0 -2px;
}
.place-name {
  font-family: var(--f-display);
  font-size: clamp(1.05rem, 0.8rem + 0.7vw, 1.45rem);
  background: linear-gradient(var(--f-stepup), var(--f-stepup)) left bottom / 0% 2px no-repeat;
  transition: background-size 0.45s var(--f-ease);
}
.place-where {
  font-size: 0.8125rem;
  color: var(--f-muted);
}
.place:hover .place-name,
.place:focus-visible .place-name {
  background-size: 100% 2px;
}
.place:focus-visible {
  outline: 2px solid var(--f-stepup);
  outline-offset: 2px;
}
.you {
  position: absolute;
  left: 0;
  top: 0;
  margin: 0;
  transform: translate(0.9rem, -2.1rem);
  font-family: var(--f-display);
  font-size: 1.1rem;
  color: var(--f-stepup-text);
  pointer-events: none;
}
.rail {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(150px, 16%);
  pointer-events: none;
}
@media (max-width: 639px) {
  .rail {
    display: none;
  }
}
.rail-link {
  position: absolute;
  left: 1.9rem;
  right: 0.25rem;
  transform: translateY(-50%);
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.2;
  color: var(--f-ink);
  text-decoration: none;
  justify-self: start;
  padding: 0.15rem 0.3rem;
  background: var(--f-ground);
  pointer-events: auto;
  translate: 0 0;
  transition: translate 0.35s var(--f-ease);
}
.rail-link:hover,
.rail-link:focus-visible {
  translate: 0.3rem 0;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.rail-link[aria-current='page'] {
  font-weight: 600;
  color: var(--f-stepup-text);
}
.rail-link:focus-visible {
  outline: 2px solid var(--f-stepup);
  outline-offset: 2px;
}
.rail-note {
  color: var(--f-muted);
  pointer-events: none;
}
.tip {
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(0.9rem, 0.9rem);
  padding: 0.55rem 0.7rem;
  background: var(--f-ground);
  border: 1px solid var(--f-line);
  pointer-events: none;
  z-index: 5;
  max-width: 16rem;
}
.tip-name {
  margin: 0;
  font-weight: 600;
  font-size: 0.875rem;
}
.tip-line {
  margin: 0.15rem 0 0;
  font-size: 0.8125rem;
  color: var(--f-muted);
}
@media (prefers-reduced-motion: reduce) {
  .place,
  .place-name,
  .rail-link {
    transition: none;
  }
}
</style>
