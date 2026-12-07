import { reactive } from 'vue';
import raw from './fieldData.json';

// The field: one dot per million people across Africa, built by
// tools/field-data/build.mjs. Every public page is a place on it (see
// docs/audits/2026-11-27-awwwards/REDESIGN.md). This module holds the
// data and the one shared state every visual reads from.

export interface Country {
  code: string;
  iso2: string;
  name: string;
  pop: number | null;
  popYear: number | null;
  rd: number | null;
  rdYear: number | null;
  dots: number;
  cx: number;
  cy: number;
  area: number;
  path: string;
}

export interface Source {
  id: string;
  label: string;
  origin: string;
  via?: string;
  url: string;
  licence: string;
}

interface FieldData {
  meta: {
    fetched: string;
    peoplePerDot: number;
    placement: string;
    projection: string;
    worldRd: { value: number; year: number } | null;
    sources: Source[];
  };
  viewBox: [number, number];
  anchors: { stepup: [number, number]; dynamerge: [number, number] };
  countries: Country[];
  dots: [number, number, number][];
}

export const DATA = raw as FieldData;
export const [VIEW_W, VIEW_H] = DATA.viewBox;
export const COUNTRIES = DATA.countries;
export const DOTS = DATA.dots;
export const WORLD_RD = DATA.meta.worldRd;
/** Label points in open ocean, so place names never sit on people. */
export const ANCHORS = DATA.anchors;

export const countryByCode = new Map(COUNTRIES.map((c) => [c.code, c]));
export const dotsOf = (code: string): number[] => {
  const ci = COUNTRIES.findIndex((c) => c.code === code);
  return DOTS.flatMap(([, , c], i) => (c === ci ? [i] : []));
};

/** Countries sorted by name, for selects and the Index. */
export const COUNTRIES_BY_NAME = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));

/**
 * Where the visitor is on the field. Each route names its place in
 * `meta.field`; the canvas reads this to choose camera, layers and
 * threads.
 */
export type Place =
  | 'rest'
  | 'about'
  | 'stepup'
  | 'dynamerge'
  | 'find'
  | 'talks'
  | 'stories'
  | 'involved'
  | 'index'
  | 'legend'
  | 'lost';

export interface Visitor {
  code: string;
  dot: number;
  age: number;
}

export const field = reactive({
  place: 'rest' as Place,
  /** Home only: how much of the founding sentence has been read (1 to 3). */
  clause: 1,
  /** Program pages: the schedule step in view (0 before the first). */
  stage: 0,
  /** Dynamerge Week 2: one track picked, or null for all. */
  track: null as number | null,
  visitor: null as Visitor | null,
  /** Country highlighted from Find or the Index ledger before submit. */
  previewCountry: null as string | null,
  /** Country under the pointer, for the tooltip. */
  hover: null as string | null,
  /**
   * Home entrance, once per visit: undyed cloth, the dye flood, the dots
   * rippling in, then done. Every other visit starts at 'done'.
   */
  intro: 'done' as 'cloth' | 'dye' | 'dots' | 'done',
  /** The visitor pressed "Hold the globe": every automatic motion stops. */
  still: false,
  /** False when WebGL is missing and the places are a plain list. */
  globeOn: true,
});

// Seeded pick so illustrative cohorts and teams are stable between visits.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick<T>(items: T[], n: number, seed: number): T[] {
  const r = seeded(seed);
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/** One StepUp cohort is 30 scholars. Which Nigerian dots is an illustration. */
export const STEPUP_COHORT = pick(dotsOf('NGA'), 30, 7);

/** Dynamerge: an illustrative track per dot (0 AI, 1 biotech, 2 clean energy). */
export const DOT_TRACK = DOTS.map((_, i) => Math.floor(seeded(i + 11)() * 3));

/**
 * Dynamerge Week 3: illustrative cross-border teams of four, each drawn
 * from four different countries in the same region of the map.
 */
export const TEAMS: number[][] = (() => {
  const r = seeded(31);
  const teams: number[][] = [];
  for (let t = 0; t < 14; t++) {
    const seed = Math.floor(r() * DOTS.length);
    const [sx, sy, sc] = DOTS[seed];
    const used = new Set([sc]);
    const team = [seed];
    const near = DOTS.map(([x, y, c], i) => ({ i, c, d: (x - sx) ** 2 + (y - sy) ** 2 })).sort(
      (a, b) => a.d - b.d,
    );
    for (const n of near) {
      if (team.length === 4) break;
      if (!used.has(n.c) && n.d > 900) {
        used.add(n.c);
        team.push(n.i);
      }
    }
    if (team.length === 4) teams.push(team);
  }
  return teams;
})();

/** Threads from the margin (mentors, Talks, Stories) to a spread of dots. */
export const MARGIN_REACH = pick(
  DOTS.map((_, i) => i),
  24,
  19,
);

export function formatPeople(n: number | null): string {
  if (n === null) return 'no figure';
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million`;
  return n.toLocaleString('en');
}

/** "22 researchers per million people (2019)" or the honest absence. */
export function researchLine(c: Country): string {
  return c.rd === null
    ? 'No research figure since 2012'
    : `${c.rd.toLocaleString('en')} researchers per million people (${c.rdYear})`;
}
