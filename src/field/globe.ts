import { gsap } from 'gsap';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineSegments,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three';
import adireUrl from './adire.svg?url';
import { FigureRig } from './figureRig';
import raw from './globeData.json';

// The globe: every person on Earth as one dot per million, and every
// country's researchers per million as an amber stalk rising from each of
// its dots. A faint shell floats at the world figure. Linear heights, so
// the gap reads as it is. Built by tools/field-data/globe.mjs.

export interface GlobeCountry {
  code: string;
  name: string;
  africa: boolean;
  pop: number | null;
  popYear: number | null;
  rd: number | null;
  rdYear: number | null;
  dots: number;
  lon: number;
  lat: number;
}
interface GlobeData {
  meta: { fetched: string; placement: string; worldRd: { value: number; year: number } | null };
  countries: GlobeCountry[];
  dots: [number, number, number][];
}
export const GLOBE: GlobeData = {
  meta: raw.meta,
  countries: raw.countries,
  dots: raw.dots.map((d): [number, number, number] => [d[0], d[1], d[2]]),
};
export const GLOBE_COUNTRIES = GLOBE.countries;

const AFRICA_ALPHA2: Record<string, string> = {
  AGO: 'AO',
  BDI: 'BI',
  BEN: 'BJ',
  BFA: 'BF',
  BWA: 'BW',
  CAF: 'CF',
  CIV: 'CI',
  CMR: 'CM',
  COD: 'CD',
  COG: 'CG',
  COM: 'KM',
  CPV: 'CV',
  DJI: 'DJ',
  DZA: 'DZ',
  EGY: 'EG',
  ERI: 'ER',
  ESH: 'EH',
  ETH: 'ET',
  GAB: 'GA',
  GHA: 'GH',
  GIN: 'GN',
  GMB: 'GM',
  GNB: 'GW',
  GNQ: 'GQ',
  KEN: 'KE',
  LBR: 'LR',
  LBY: 'LY',
  LSO: 'LS',
  MAR: 'MA',
  MDG: 'MG',
  MLI: 'ML',
  MOZ: 'MZ',
  MRT: 'MR',
  MUS: 'MU',
  MWI: 'MW',
  NAM: 'NA',
  NER: 'NE',
  NGA: 'NG',
  RWA: 'RW',
  SDN: 'SD',
  SEN: 'SN',
  SLE: 'SL',
  SOM: 'SO',
  SSD: 'SS',
  STP: 'ST',
  SWZ: 'SZ',
  SYC: 'SC',
  TCD: 'TD',
  TGO: 'TG',
  TUN: 'TN',
  TZA: 'TZ',
  UGA: 'UG',
  ZAF: 'ZA',
  ZMB: 'ZM',
  ZWE: 'ZW',
};

export function countryFlag(code: string): string {
  const a2 = AFRICA_ALPHA2[code];
  if (!a2) return '';
  return String.fromCodePoint(0x1f1e6 + a2.charCodeAt(0) - 65, 0x1f1e6 + a2.charCodeAt(1) - 65);
}
// Only Africa is drawn. The world figure stays as the shell, the one
// outside number the continent is measured against.
const DOTS = GLOBE.dots.filter(([, , c]) => GLOBE_COUNTRIES[c].africa);
const RD_MAX = Math.max(
  GLOBE.meta.worldRd?.value ?? 0,
  ...GLOBE_COUNTRIES.filter((c) => c.africa).map((c) => c.rd ?? 0),
);
/** Height of a stalk above the surface (globe radius 1). */
export const STALK = 0.55;
const heightOf = (rd: number) => (rd / RD_MAX) * STALK;
const WORLD_H = GLOBE.meta.worldRd ? heightOf(GLOBE.meta.worldRd.value) : 0;

const RAD = Math.PI / 180;
/** Portraits held over the cohort. */
export const FACES = 10;
const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);
function dir(lon: number, lat: number, out = new Vector3()) {
  const c = Math.cos(lat * RAD);
  return out.set(c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD));
}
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

const codeIndex = new Map(GLOBE_COUNTRIES.map((c, i) => [c.code, i]));
const dotsIn = (code: string) =>
  DOTS.flatMap(([, , c], i) => (GLOBE_COUNTRIES[c].code === code ? [i] : []));

/** Illustrative StepUp cohort: 30 of Nigeria's dots, fixed seed. */
const COHORT = (() => {
  const pool = dotsIn('NGA');
  const r = seeded(7);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 30);
})();

/** Illustrative Dynamerge teams: four dots from four African countries. */
const TEAMS = (() => {
  const r = seeded(31);
  const africa = DOTS.flatMap(([, , c], i) => (GLOBE_COUNTRIES[c].africa ? [i] : []));
  const teams: { dots: number[]; track: number }[] = [];
  for (let t = 0; t < 18; t++) {
    const seed = africa[Math.floor(r() * africa.length)];
    const [sx, sy, sc] = DOTS[seed];
    const used = new Set([sc]);
    const team = [seed];
    const near = africa
      .map((i) => ({ i, c: DOTS[i][2], d: (DOTS[i][0] - sx) ** 2 + (DOTS[i][1] - sy) ** 2 }))
      .sort((a, b) => a.d - b.d);
    for (const n of near) {
      if (team.length === 4) break;
      if (!used.has(n.c) && n.d > 12) {
        used.add(n.c);
        team.push(n.i);
      }
    }
    if (team.length === 4) teams.push({ dots: team, track: t % 3 });
  }
  return teams;
})();

export interface Pose {
  lon: number;
  lat: number;
  /** Camera distance in globe radii. */
  dist: number;
  /** Where the globe's centre sits on screen, 0 to 1. */
  cx: number;
  cy: number;
  /** Research stalks, 0 flat to 1 at true height. */
  lift: number;
  shell: number;
  cohort: number;
  /** Separate overrides for StepUp threads and faces; default to `cohort`. */
  threads?: number;
  faces?: number;
  /** Mentor arcs onto standing students; defaults to `cohort`. */
  mentorReach?: number;
  /** Dynamerge Week 2 track dot tinting, 0 to 1. */
  trackDots?: number;
  teams: number;
  /** Degrees per second of idle turn. */
  spin: number;
}

export interface Figure {
  el: HTMLElement;
  src?: string;
  /** Height as a share of the globe's radius on screen. */
  size: number;
  lon?: number;
  lat?: number;
  /** Degrees from the top of the globe's edge, for rim figures. */
  rim?: number;
}

export interface Place3D {
  el: HTMLElement;
  kind: 'ground' | 'orbit';
  lon?: number;
  lat?: number;
  angle?: number;
}

const TRACK = ['#ffd25a', '#5edbe7', '#7fe0a0'];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

const commonVert = /* glsl */ `
  uniform float uPixel;
  varying float vFace;
  float facing(vec3 p) {
    vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 n = normalize((modelMatrix * vec4(normalize(p), 0.0)).xyz);
    return dot(n, normalize(cameraPosition - w));
  }
`;
const discFrag = /* glsl */ `
  varying float vFace;
  varying vec3 vCol;
  varying float vA;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q);
    if (d > 0.5) discard;
    float edge = smoothstep(0.5, 0.36, d);
    // Dots soften toward the edge, so the continent sits on the curve.
    float vis = mix(0.08, 1.0, smoothstep(-0.05, 0.4, vFace));
    gl_FragColor = vec4(vCol, edge * vis * vA);
  }
`;

export class Globe {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(28, 1, 0.1, 100);
  private earth = new Group();
  private people: ShaderMaterial;
  private stalks: ShaderMaterial;
  private tips: ShaderMaterial;
  private shellMat: ShaderMaterial;
  private threadMat: ShaderMaterial;
  private teamMat: ShaderMaterial;
  private satMat: ShaderMaterial;
  private satGeo = new BufferGeometry();
  private w = 1;
  private h = 1;
  private pose: Pose;
  private drag = { lon: 0, lat: 0 };
  private spun = 0;
  private places: Place3D[] = [];
  private orbitTurn = 0;
  private reduced: boolean;
  /** A place link is under the pointer or has focus, so it must not move. */
  private held = false;
  /** The visitor asked the globe to hold still. */
  private still = false;
  /** Animation time in seconds; it stops while the globe is still. */
  private clock = 0;
  private ro: ResizeObserver;
  private tick = (_time: number, delta: number) => this.frame(delta);
  private v = new Vector3();
  private focusCountry = -1;
  private hoverSat = -1;
  private sea: ShaderMaterial;
  private faceMat: ShaderMaterial;
  private mentorMat = this.arcMaterial();
  private mentorArcs: LineSegments | null = null;
  private beaconPinGeo = new BufferGeometry();
  private beaconPinMat: ShaderMaterial;
  private beaconDotGeo = new BufferGeometry();
  private beaconDotMat: ShaderMaterial;
  private beaconOn = 0;
  private faceAt: Vector3[] = [];
  private faces: HTMLElement[] = [];
  private figures: (Figure & { at: Vector3 })[] = [];
  private rig: FigureRig | null = null;
  private onGlobalMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      this.rig?.setPointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    }
  };
  /** Called with the country code under the pointer, or null. */
  onHover: (code: string | null, x: number, y: number) => void = () => {};
  /** Called when the user clicks/taps a country without dragging. */
  onSelect: (code: string) => void = () => {};

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, initial: Pose) {
    this.canvas = canvas;
    this.reduced = false;
    this.pose = {
      threads: initial.cohort,
      faces: initial.cohort,
      mentorReach: initial.cohort,
      trackDots: 0,
      ...initial,
    };
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.autoClear = false;
    this.scene.add(this.earth);
    this.camera.position.set(0, 0, initial.dist);

    const n = DOTS.length;
    const pos = new Float32Array(n * 3);
    const country = new Float32Array(n);
    const mark = new Float32Array(n);
    const trackAttr = new Float32Array(n);
    // Entrance ripple: each dot's distance from Nigeria, 0 to 1.
    const rip = new Float32Array(n);
    const ngaC = GLOBE_COUNTRIES[codeIndex.get('NGA') ?? 0];
    const origin = dir(ngaC.lon, ngaC.lat);
    const cohort = new Set(COHORT);
    DOTS.forEach(([lon, lat, c], i) => {
      dir(lon, lat, this.v).toArray(pos, i * 3);
      country[i] = c;
      mark[i] = cohort.has(i) ? 1 : 0;
      trackAttr[i] = Math.floor(seeded(i + 11)() * 3);
      rip[i] = this.v.angleTo(origin);
    });
    const ripMax = Math.max(...rip);
    rip.forEach((r, i) => (rip[i] = r / ripMax));
    const pg = new BufferGeometry();
    pg.setAttribute('position', new BufferAttribute(pos, 3));
    pg.setAttribute('aCountry', new BufferAttribute(country, 1));
    pg.setAttribute('aMark', new BufferAttribute(mark, 1));
    pg.setAttribute('aTrack', new BufferAttribute(trackAttr, 1));
    pg.setAttribute('aRip', new BufferAttribute(rip, 1));
    this.people = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uPixel: { value: 1 },
        uFocus: { value: -1 },
        uRip: { value: 2 },
        uCohort: { value: 0 },
        uTrackDots: { value: 0 },
        uTrack: { value: -1 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        ${commonVert}
        attribute float aCountry;
        attribute float aMark;
        attribute float aTrack;
        attribute float aRip;
        uniform float uRip;
        uniform float uFocus;
        uniform float uCohort;
        uniform float uTrackDots;
        uniform float uTrack;
        uniform float uTime;
        varying vec3 vCol;
        varying float vA;
        vec3 trackColor(float t) {
          if (t < 0.5) return vec3(1.0, 0.824, 0.353);
          if (t < 1.5) return vec3(0.369, 0.859, 0.906);
          return vec3(0.498, 0.878, 0.627);
        }
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFace = facing(position);
          float focus = step(abs(aCountry - uFocus), 0.5);
          float c = aMark * uCohort;
          vec3 baseCol = mix(vec3(1.0, 0.95, 0.88), vec3(1.0, 0.78, 0.25), c);
          float matchTrack = uTrack < 0.0 ? 1.0 : step(abs(aTrack - uTrack), 0.5);
          baseCol = mix(baseCol, trackColor(aTrack), uTrackDots * 0.92);
          vCol = baseCol;
          float on = clamp((uRip - aRip) * 14.0, 0.0, 1.0);
          // Each dot twinkles at its own pace; a slow mustard aurora wave
          // drifts across the continent every few seconds.
          float seed = fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float twinkle = 0.78 + 0.22 * sin(uTime * (1.2 + seed * 1.6) + seed * 6.283);
          float wave = smoothstep(0.82, 1.0, sin(position.x * 5.0 + position.y * 3.0 - uTime * 0.55));
          vCol = mix(vCol, vec3(1.0, 0.8, 0.36), wave * 0.75 * (1.0 - uTrackDots * 0.6));
          float trackFade = mix(1.0, mix(0.45, 1.0, matchTrack), uTrackDots);
          vA = 0.95 * on * twinkle * trackFade;
          float beat = 1.0 + c * 0.35 * (0.5 + 0.5 * sin(uTime * 2.2 + position.x * 40.0));
          float trackSize = uTrack >= 0.0 ? uTrackDots * matchTrack * 1.35 : 0.0;
          gl_PointSize = uPixel * (2.4 + focus * 1.8 + c * 2.2 + trackSize) * beat * (6.0 / -mv.z) * (0.4 + 0.6 * on + 0.5 * on * (1.0 - on) * 4.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: discFrag,
    });
    this.earth.add(new Points(pg, this.people));

    // Stalks and their tips, only for countries with a research figure.
    const withRd = DOTS.flatMap(([, , c], i) => (GLOBE_COUNTRIES[c].rd !== null ? [i] : []));
    const sPos = new Float32Array(withRd.length * 6);
    const sEnd = new Float32Array(withRd.length * 2);
    const sH = new Float32Array(withRd.length * 2);
    const sDelay = new Float32Array(withRd.length * 2);
    const tPos = new Float32Array(withRd.length * 3);
    const tH = new Float32Array(withRd.length);
    const tDelay = new Float32Array(withRd.length);
    withRd.forEach((i, k) => {
      const [lon, lat, c] = DOTS[i];
      dir(lon, lat, this.v);
      this.v.toArray(sPos, k * 6);
      this.v.toArray(sPos, k * 6 + 3);
      this.v.toArray(tPos, k * 3);
      sEnd[k * 2 + 1] = 1;
      const hh = heightOf(GLOBE_COUNTRIES[c].rd!);
      sH[k * 2] = sH[k * 2 + 1] = tH[k] = hh;
      // The wave starts at the tallest stalks and spreads by height.
      const d = 1 - hh / STALK + seeded(i)() * 0.12;
      sDelay[k * 2] = sDelay[k * 2 + 1] = tDelay[k] = d;
    });
    const liftVert = /* glsl */ `
      ${commonVert}
      attribute float aH;
      attribute float aDelay;
      uniform float uLift;
      float grown() {
        float g = clamp((uLift * 1.7 - aDelay * 0.7), 0.0, 1.0);
        return 1.0 - pow(1.0 - g, 3.0);
      }
    `;
    const sg = new BufferGeometry();
    sg.setAttribute('position', new BufferAttribute(sPos, 3));
    sg.setAttribute('aEnd', new BufferAttribute(sEnd, 1));
    sg.setAttribute('aH', new BufferAttribute(sH, 1));
    sg.setAttribute('aDelay', new BufferAttribute(sDelay, 1));
    this.stalks = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      uniforms: { uPixel: { value: 1 }, uLift: { value: 0 } },
      vertexShader: /* glsl */ `
        ${liftVert}
        attribute float aEnd;
        varying float vEnd;
        void main() {
          vec3 p = position * (1.0 + aEnd * aH * grown());
          vFace = facing(position);
          vEnd = aEnd;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vFace;
        varying float vEnd;
        void main() {
          float vis = mix(0.06, 1.0, smoothstep(-0.12, 0.08, vFace));
          gl_FragColor = vec4(mix(vec3(0.92, 0.62, 0.12), vec3(1.0, 0.84, 0.3), vEnd), 0.85 * vEnd * vis);
        }`,
    });
    this.earth.add(new LineSegments(sg, this.stalks));

    const tg = new BufferGeometry();
    tg.setAttribute('position', new BufferAttribute(tPos, 3));
    tg.setAttribute('aH', new BufferAttribute(tH, 1));
    tg.setAttribute('aDelay', new BufferAttribute(tDelay, 1));
    this.tips = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      uniforms: { uPixel: { value: 1 }, uLift: { value: 0 } },
      vertexShader: /* glsl */ `
        ${liftVert}
        varying vec3 vCol;
        varying float vA;
        void main() {
          float g = grown();
          vec3 p = position * (1.0 + aH * g);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vFace = facing(position);
          vCol = vec3(1.0, 0.82, 0.32);
          vA = g * 0.95 * smoothstep(0.004, 0.03, aH);
          gl_PointSize = uPixel * 1.9 * (6.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: discFrag,
    });
    this.earth.add(new Points(tg, this.tips));

    // The world figure as a shell of fine points.
    const SN = 4200;
    const shPos = new Float32Array(SN * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < SN; i++) {
      const y = 1 - (i / (SN - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      shPos.set(
        [Math.cos(golden * i) * r, y, Math.sin(golden * i) * r].map((v) => v * (1 + WORLD_H)),
        i * 3,
      );
    }
    const shg = new BufferGeometry();
    shg.setAttribute('position', new BufferAttribute(shPos, 3));
    this.shellMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPixel: { value: 1 }, uShell: { value: 0 } },
      vertexShader: /* glsl */ `
        ${commonVert}
        uniform float uShell;
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFace = facing(position);
          vCol = vec3(1.0, 0.86, 0.55);
          // Only the shell's edge shows, a halo at the world figure's height.
          vA = uShell * 0.7 * smoothstep(0.45, 0.05, abs(vFace));
          gl_PointSize = uPixel * 1.1 * (6.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: discFrag,
    });
    this.earth.add(new Points(shg, this.shellMat));

    // StepUp: threads from mentors anywhere in the world to the cohort.
    const tr = seeded(19);
    const mentorFrom = Array.from({ length: 8 }, () => DOTS[Math.floor(tr() * DOTS.length)]);
    // Mentors arrive from the margin, high above the continent.
    const threads: {
      a: Vector3;
      b: Vector3;
      ra: number;
      rb: number;
      bulge: number;
      col: number[];
    }[] = [];
    COHORT.forEach((i, k) => {
      const m = mentorFrom[k % mentorFrom.length];
      threads.push({
        a: dir(m[0], m[1]),
        b: dir(DOTS[i][0], DOTS[i][1]),
        ra: 1.55,
        rb: 1,
        bulge: 0.35,
        col: hex('#ffd25a'),
      });
    });
    this.threadMat = this.arcMaterial();
    this.earth.add(this.arcs(threads, this.threadMat));

    // Dynamerge: teams across borders, coloured by track.
    const team: typeof threads = [];
    for (const t of TEAMS) {
      for (let a = 0; a < 4; a++)
        for (let b = a + 1; b < 4; b++) {
          const [p, q] = [DOTS[t.dots[a]], DOTS[t.dots[b]]];
          team.push({
            a: dir(p[0], p[1]),
            b: dir(q[0], q[1]),
            ra: 1,
            rb: 1,
            bulge: 0.06,
            col: hex(TRACK[t.track]),
          });
        }
    }
    this.teamMat = this.arcMaterial();
    this.earth.add(this.arcs(team, this.teamMat));

    this.satGeo.setAttribute('position', new BufferAttribute(new Float32Array(48 * 3), 3));
    this.satGeo.setAttribute('aHot', new BufferAttribute(new Float32Array(48), 1));
    this.satMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPixel: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uPixel;
        attribute float aHot;
        varying vec3 vCol;
        varying float vA;
        varying float vFace;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFace = 1.0;
          vCol = mix(vec3(1.0, 0.95, 0.88), vec3(1.0, 0.78, 0.25), aHot);
          vA = 1.0;
          gl_PointSize = uPixel * (4.0 + aHot * 5.0) * (6.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: discFrag,
    });
    this.scene.add(new Points(this.satGeo, this.satMat));

    // The sea: a flat-shaded sphere in blocked violet planes, printed with
    // an adire tile, so the globe reads as an illustration, not a photo.
    const tex = new TextureLoader().load(adireUrl);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(18, 9);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    this.sea = new ShaderMaterial({
      uniforms: {
        uTex: { value: tex },
        uRepeat: { value: tex.repeat },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN;
        void main() {
          vUv = uv;
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        uniform vec2 uRepeat;
        varying vec2 vUv;
        varying vec3 vN;
        void main() {
          vec3 n = normalize(vN);
          // Three soft coloured lights, no hard edges: a warm peach key
          // from the upper left, a cool lilac fill from the lower right,
          // and a pink rim on the lit edge.
          float key = max(dot(n, normalize(vec3(-0.6, 0.65, 0.45))), 0.0);
          float fill = max(dot(n, normalize(vec3(0.7, -0.55, 0.3))), 0.0);
          float rim = pow(1.0 - max(n.z, 0.0), 2.6);
          vec3 c = vec3(0.13, 0.06, 0.33);
          c += vec3(0.3, 0.16, 0.42) * pow(key, 1.3);
          c += vec3(0.42, 0.24, 0.16) * pow(key, 4.0) * 0.55;
          c += vec3(0.16, 0.14, 0.42) * pow(fill, 1.6) * 0.8;
          c += vec3(0.85, 0.35, 0.65) * rim * (0.25 + 0.55 * key);
          float ink = texture2D(uTex, vUv * uRepeat).a;
          c = mix(c, vec3(0.62, 0.5, 1.0), ink * (0.12 + 0.22 * key));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.earth.add(new Mesh(new SphereGeometry(0.992, 96, 64), this.sea));

    // Halo: the back of a larger sphere, glowing at the silhouette and
    // strongest at the upper left, where the key light comes from.
    const halo = new Mesh(
      new SphereGeometry(1.2, 64, 48),
      new ShaderMaterial({
        side: BackSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec3 vN;
          void main() {
            vN = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN;
          void main() {
            // Brightest against the globe's edge, gone by the halo's own edge.
            float glow = pow(smoothstep(0.0, -0.56, vN.z), 2.2);
            float side = 0.55 + 0.45 * dot(normalize(vN.xy), normalize(vec2(-0.6, 0.65)));
            vec3 col = mix(vec3(0.45, 0.28, 1.0), vec3(1.0, 0.5, 0.75), side * 0.6);
            gl_FragColor = vec4(col, glow * side * 0.55);
          }`,
      }),
    );
    this.scene.add(halo);

    // Faces: portraits held above the StepUp cohort, each on a thread
    // down to its own dot.
    const nga = GLOBE_COUNTRIES[codeIndex.get('NGA') ?? 0];
    const up = dir(nga.lon, nga.lat);
    const east = new Vector3(0, 1, 0).cross(up).normalize();
    const north = up.clone().cross(east).normalize();
    const fPos: number[] = [];
    for (let k = 0; k < FACES; k++) {
      const a = (k / FACES) * Math.PI * 2 + 0.3;
      const p = up
        .clone()
        .addScaledVector(east, Math.cos(a) * 0.42)
        .addScaledVector(north, Math.sin(a) * 0.3)
        .normalize()
        .multiplyScalar(1.3);
      this.faceAt.push(p);
      const d = DOTS[COHORT[k]];
      fPos.push(...dir(d[0], d[1]).toArray(), ...p.toArray());
    }
    const fg = new BufferGeometry();
    fg.setAttribute('position', new BufferAttribute(new Float32Array(fPos), 3));
    this.faceMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uOn: { value: 0 } },
      vertexShader: /* glsl */ `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uOn; void main() { gl_FragColor = vec4(1.0, 0.82, 0.32, 0.8 * uOn); }`,
    });
    this.earth.add(new LineSegments(fg, this.faceMat));

    // Visitor beacon on /find: a rising mustard needle and pulsing halo dot.
    this.beaconPinGeo.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
    this.beaconPinGeo.setAttribute('aEnd', new BufferAttribute(new Float32Array([0, 1]), 1));
    this.beaconPinMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uOn: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aEnd;
        varying float vEnd;
        void main() {
          vEnd = aEnd;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOn;
        varying float vEnd;
        void main() {
          gl_FragColor = vec4(1.0, 0.82, 0.3, uOn * (1.0 - vEnd * 0.65));
        }`,
    });
    this.earth.add(new LineSegments(this.beaconPinGeo, this.beaconPinMat));

    this.beaconDotGeo.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
    this.beaconDotMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPixel: { value: 1 }, uOn: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        ${commonVert}
        uniform float uOn;
        uniform float uTime;
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFace = facing(position);
          vCol = vec3(1.0, 0.84, 0.32);
          float pulse = 1.0 + 0.35 * sin(uTime * 3.2);
          vA = uOn;
          gl_PointSize = uPixel * 11.0 * pulse * (6.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vFace;
        varying vec3 vCol;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float core = smoothstep(0.24, 0.14, d);
          float ring = smoothstep(0.5, 0.42, d) * smoothstep(0.28, 0.36, d);
          float vis = mix(0.1, 1.0, smoothstep(-0.05, 0.3, vFace));
          gl_FragColor = vec4(vCol, (core + ring * 0.85) * vis * vA);
        }`,
    });
    this.earth.add(new Points(this.beaconDotGeo, this.beaconDotMat));

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.bindPointer();
    addEventListener('pointermove', this.onGlobalMove, { passive: true });
    gsap.ticker.add(this.tick);
  }

  private arcMaterial() {
    return new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uDraw: { value: 0 },
        uTime: { value: 0 },
        uPixel: { value: 1 },
        uTrack: { value: -1 },
      },
      vertexShader: /* glsl */ `
        ${commonVert}
        attribute float aT;
        attribute vec3 aCol;
        attribute float aTrack;
        varying float vT;
        varying vec3 vCol;
        varying float vOn;
        uniform float uTrack;
        void main() {
          vT = aT;
          vCol = aCol;
          vFace = facing(position);
          vOn = (uTrack < 0.0 || abs(aTrack - uTrack) < 0.5) ? 1.0 : 0.12;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDraw;
        uniform float uTime;
        varying float vT;
        varying vec3 vCol;
        varying float vFace;
        varying float vOn;
        void main() {
          if (vT > uDraw) discard;
          float vis = mix(0.22, 1.0, smoothstep(-0.25, 0.15, vFace));
          float wave = smoothstep(0.76, 0.98, fract(vT * 2.5 - uTime * 0.55));
          float head = smoothstep(0.08, 0.0, uDraw - vT) * step(uDraw, 0.995);
          float boost = max(wave, head);
          vec3 col = mix(vCol, vec3(1.0), boost * 0.52);
          float alpha = (0.62 + 0.38 * boost) * vis * vOn;
          gl_FragColor = vec4(col, alpha);
        }`,
    });
  }

  private arcs(
    list: { a: Vector3; b: Vector3; ra: number; rb: number; bulge: number; col: number[] }[],
    mat: ShaderMaterial,
  ) {
    const SEG = 48;
    const pos = new Float32Array(list.length * SEG * 6);
    const t = new Float32Array(list.length * SEG * 2);
    const col = new Float32Array(list.length * SEG * 6);
    const track = new Float32Array(list.length * SEG * 2);
    const p = new Vector3();
    const q = new Vector3();
    const point = (arc: (typeof list)[number], s: number, out: Vector3) => {
      const ang = arc.a.angleTo(arc.b);
      const sin = Math.sin(ang) || 1;
      out
        .copy(arc.a)
        .multiplyScalar(Math.sin((1 - s) * ang) / sin)
        .addScaledVector(arc.b, Math.sin(s * ang) / sin)
        .normalize();
      const r =
        arc.ra + (arc.rb - arc.ra) * s + Math.sin(s * Math.PI) * arc.bulge * Math.max(0.3, ang);
      return out.multiplyScalar(r);
    };
    list.forEach((arc, k) => {
      const tk = TRACK.findIndex((h) => hex(h).every((v, i) => Math.abs(v - arc.col[i]) < 1e-6));
      for (let s = 0; s < SEG; s++) {
        const o = (k * SEG + s) * 2;
        point(arc, s / SEG, p).toArray(pos, o * 3);
        point(arc, (s + 1) / SEG, q).toArray(pos, o * 3 + 3);
        t[o] = s / SEG;
        t[o + 1] = (s + 1) / SEG;
        col.set(arc.col, o * 3);
        col.set(arc.col, o * 3 + 3);
        track[o] = track[o + 1] = tk;
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aT', new BufferAttribute(t, 1));
    g.setAttribute('aCol', new BufferAttribute(col, 3));
    g.setAttribute('aTrack', new BufferAttribute(track, 1));
    return new LineSegments(g, mat);
  }

  setPlaces(places: Place3D[]) {
    this.places = places;
    this.measure();
  }
  private widths: number[] = [];
  private heights: number[] = [];
  private measure() {
    this.widths = this.places.map((p) => p.el.offsetWidth);
    this.heights = this.places.map((p) => p.el.offsetHeight);
  }

  /** Move to a new pose. Big moves are slow; reduced motion jumps. */
  go(target: Partial<Pose>, duration = 2.2) {
    const d = this.reduced ? 0 : duration;
    const t = { ...target };
    // Take the short way round.
    if (t.lon !== undefined) {
      const cur = this.pose.lon + this.spun;
      const delta = ((((t.lon - cur) % 360) + 540) % 360) - 180;
      this.pose.lon = cur;
      this.spun = 0;
      t.lon = cur + delta;
    }
    const nextCohort = t.cohort ?? this.pose.cohort;
    if (t.threads === undefined && t.cohort !== undefined) t.threads = t.cohort;
    if (t.faces === undefined && t.cohort !== undefined) t.faces = t.cohort;
    if (t.mentorReach === undefined && t.cohort !== undefined) t.mentorReach = t.cohort;
    if (t.trackDots === undefined) t.trackDots = 0;
    gsap.to(this.pose, { ...t, duration: d, ease: 'expo.inOut', overwrite: 'auto' });
    const drawThreads = t.threads ?? this.pose.threads ?? nextCohort;
    const drawMentors = t.mentorReach ?? this.pose.mentorReach ?? nextCohort;
    gsap.to(this.threadMat.uniforms.uDraw, {
      value: drawThreads > 0 ? drawThreads : 0,
      duration: this.reduced ? 0 : 2.6,
      delay: this.reduced ? 0 : 0.6,
      ease: 'power2.inOut',
      overwrite: 'auto',
    });
    gsap.to(this.mentorMat.uniforms.uDraw, {
      value: drawMentors > 0 ? drawMentors : 0,
      duration: this.reduced ? 0 : 2.4,
      delay: this.reduced ? 0 : 0.8,
      ease: 'power2.inOut',
      overwrite: 'auto',
    });
    gsap.to(this.teamMat.uniforms.uDraw, {
      value: t.teams ?? this.pose.teams,
      duration: this.reduced ? 0 : 2.2,
      delay: this.reduced ? 0 : 0.5,
      ease: 'power2.inOut',
      overwrite: 'auto',
    });
  }

  /** Light a pulsing mustard beacon pin on one country/dot location. */
  setBeacon(lon: number | null, lat: number | null) {
    if (lon === null || lat === null) {
      this.beaconOn = 0;
      return;
    }
    dir(lon, lat, this.v);
    const pinPos = this.beaconPinGeo.attributes.position as BufferAttribute;
    pinPos.setXYZ(0, this.v.x, this.v.y, this.v.z);
    pinPos.setXYZ(1, this.v.x * 1.18, this.v.y * 1.18, this.v.z * 1.18);
    pinPos.needsUpdate = true;
    const dotPos = this.beaconDotGeo.attributes.position as BufferAttribute;
    dotPos.setXYZ(0, this.v.x * 1.005, this.v.y * 1.005, this.v.z * 1.005);
    dotPos.needsUpdate = true;
    this.beaconOn = 1;
  }

  /** Entrance: dots appear in a ripple out from Nigeria. */
  ripple(duration: number) {
    const u = this.people.uniforms.uRip;
    u.value = 0;
    gsap.to(u, { value: 1.08, duration, ease: 'power1.in' });
  }
  setTrack(track: number | null) {
    const v = track ?? -1;
    this.teamMat.uniforms.uTrack.value = v;
    this.people.uniforms.uTrack.value = v;
  }
  setFocus(code: string | null) {
    this.focusCountry = code ? (codeIndex.get(code) ?? -1) : -1;
  }
  /**
   * Students drawn on the globe. A pin stands upright on its country; a
   * rim figure sits on the globe's edge at an angle from the top.
   */
  setFigures(figs: Figure[], arrived = false) {
    this.figures = figs.map((f) => ({ ...f, at: dir(f.lon ?? 0, f.lat ?? 0) }));
    this.rig?.destroy();
    const names = figs.map((f) => f.src ?? '').filter(Boolean);
    if (names.length) {
      this.rig = new FigureRig(names, arrived);
      this.rig.resize(this.w, this.h, this.renderer.getPixelRatio());
    }
    // Mentors reach each standing student from the margin above the
    // continent; drawn in the third clause.
    if (this.mentorArcs) this.earth.remove(this.mentorArcs);
    const r = seeded(43);
    const col = hex('#ffd25a');
    const arcs = this.figures
      .filter((f) => f.rim === undefined)
      .flatMap((f) =>
        [0, 1].map(() => ({
          a: dir(f.lon! + (r() - 0.5) * 40, f.lat! + 10 + r() * 15),
          b: f.at,
          ra: 1.35,
          rb: 1,
          bulge: 0.08,
          col,
        })),
      );
    this.mentorArcs = this.arcs(arcs, this.mentorMat);
    this.earth.add(this.mentorArcs);
  }
  setFiguresState(arrived: boolean, away: boolean) {
    this.rig?.setArrived(arrived, this.reduced);
    this.rig?.setAway(away, this.reduced);
  }
  setFaces(els: HTMLElement[]) {
    this.faces = els;
  }
  setHotPlace(i: number) {
    this.hoverSat = i;
  }
  /** Stop the spin and the orbit while someone aims at a place. */
  hold(on: boolean) {
    this.held = on;
  }
  /** Stop every automatic motion until the visitor lets it turn again. */
  setStill(on: boolean) {
    this.still = on;
  }
  countryOf(code: string) {
    const c = GLOBE_COUNTRIES[codeIndex.get(code) ?? -1];
    return c?.africa ? c : undefined;
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.measure();
    this.camera.aspect = this.w / this.h;
    const px =
      this.renderer.getPixelRatio() * Math.min(1.6, Math.max(0.8, Math.min(this.w, this.h) / 700));
    for (const m of [this.people, this.tips, this.shellMat, this.satMat, this.beaconDotMat])
      m.uniforms.uPixel.value = px;
    this.rig?.resize(this.w, this.h, this.renderer.getPixelRatio());
  }

  private bindPointer() {
    let down: { x: number; y: number; lon: number; lat: number; moved: boolean } | null = null;
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, lon: this.drag.lon, lat: this.drag.lat, moved: false };
      gsap.killTweensOf(this.drag);
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (down) {
        const k = 160 / Math.min(this.w, this.h);
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        if (Math.hypot(dx, dy) > 4) down.moved = true;
        this.drag.lon = down.lon - dx * k;
        this.drag.lat = Math.max(-60, Math.min(60, down.lat + dy * k));
        return;
      }
      this.pick(e.clientX, e.clientY);
    });
    const up = (e: PointerEvent) => {
      if (!down) return;
      const wasClick = !down.moved;
      down = null;
      if (wasClick) {
        const hit = this.nearestCountry(e.clientX, e.clientY);
        if (hit.country) this.onSelect(hit.country.code);
      }
      if (!this.reduced)
        gsap.to(this.drag, { lon: 0, lat: 0, duration: 2.4, delay: 3.5, ease: 'expo.inOut' });
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => {
      if (!down) this.onHover(null, 0, 0);
    });
  }

  private nearestCountry(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect();
    let best: GlobeCountry | null = null;
    let bestD = 28 ** 2;
    let bx = 0;
    let by = 0;
    for (const c of GLOBE_COUNTRIES) {
      if (!c.africa) continue;
      const s = this.project(dir(c.lon, c.lat, this.v), true);
      if (!s) continue;
      const d = (s[0] + r.left - x) ** 2 + (s[1] + r.top - y) ** 2;
      if (d < bestD) [best, bestD, bx, by] = [c, d, s[0], s[1]];
    }
    return { country: best, x: bx, y: by };
  }

  private pick(x: number, y: number) {
    const hit = this.nearestCountry(x, y);
    this.onHover(hit.country?.code ?? null, hit.x, hit.y);
  }

  /** Screen position (px in the canvas) of a point in globe space. */
  project(p: Vector3, inEarth: boolean): [number, number, number] | null {
    const w = p.clone();
    if (inEarth) w.applyMatrix4(this.earth.matrixWorld);
    const facing = w.clone().normalize().dot(this.camera.position.clone().sub(w).normalize());
    w.project(this.camera);
    if (!Number.isFinite(w.x) || !Number.isFinite(w.y) || !Number.isFinite(w.z) || w.z > 1)
      return null;
    return [(w.x * 0.5 + 0.5) * this.w, (-w.y * 0.5 + 0.5) * this.h, facing];
  }

  private frame(delta: number) {
    const p = this.pose;
    const turning = !this.reduced && !this.held && !this.still;
    if (turning) this.spun += (p.spin * delta) / 1000;
    if (!this.still) this.clock += delta / 1000;
    this.earth.rotation.set(
      (p.lat + this.drag.lat) * RAD,
      -(p.lon + this.spun + this.drag.lon) * RAD,
      0,
      'XYZ',
    );
    this.camera.position.set(0, 0, p.dist);
    this.camera.setViewOffset(
      this.w,
      this.h,
      -(p.cx - 0.5) * this.w,
      -(p.cy - 0.5) * this.h,
      this.w,
      this.h,
    );
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.people.uniforms.uFocus.value = this.focusCountry;
    this.people.uniforms.uCohort.value = p.cohort;
    this.people.uniforms.uTrackDots.value = p.trackDots ?? 0;
    const t = this.reduced ? 0 : this.clock;
    this.people.uniforms.uTime.value = t;
    this.threadMat.uniforms.uTime.value = t;
    this.teamMat.uniforms.uTime.value = t;
    this.mentorMat.uniforms.uTime.value = t;
    this.beaconPinMat.uniforms.uOn.value = this.beaconOn;
    this.beaconPinMat.uniforms.uTime.value = t;
    this.beaconDotMat.uniforms.uOn.value = this.beaconOn;
    this.beaconDotMat.uniforms.uTime.value = t;
    this.stalks.uniforms.uLift.value = p.lift;
    this.tips.uniforms.uLift.value = p.lift;
    this.shellMat.uniforms.uShell.value = p.shell;
    const facesOn = p.faces ?? p.cohort;
    this.faceMat.uniforms.uOn.value = facesOn;
    this.scene.updateMatrixWorld();
    // The globe's centre and radius on screen place every figure.
    const c = this.project(this.v.set(0, 0, 0), false);
    const radius = this.h / 2 / (Math.tan(14 * RAD) * Math.sqrt(p.dist * p.dist - 1));
    this.figures.forEach((f, idx) => {
      if (!c) return;
      let x: number;
      let y: number;
      let turn = 0;
      let depth = 1;
      let fade = 1;
      if (f.rim !== undefined) {
        turn = f.rim * RAD;
        // A little inside the edge, so they sit on it rather than hover.
        x = c[0] + Math.sin(turn) * radius * 0.95;
        y = c[1] - Math.cos(turn) * radius * 0.95;
      } else {
        const s = this.project(f.at, true);
        if (!s) return;
        [x, y] = s;
        // Students turning toward the edge shrink and fade with the
        // ground they stand on.
        const k = Math.min(1, Math.max(0, (s[2] - 0.15) / 0.5));
        depth = 0.6 + 0.4 * k;
        fade = k;
      }
      const heightPx = f.size * radius * depth;
      f.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      f.el.style.rotate = `${turn.toFixed(3)}rad`;
      // The figure is sized in em: 10em is its full height.
      f.el.style.fontSize = `${(heightPx / 10).toFixed(2)}px`;
      f.el.style.opacity = fade.toFixed(2);
      this.rig?.updateInstance(idx, x, y, heightPx, turn, fade);
    });
    this.rig?.step(t, this.w, this.h, this.reduced || this.still);
    const faceCount = this.faces.length;
    this.faces.forEach((el, k) => {
      const s = this.project(this.faceAt[k], true);
      if (!s) return;
      const stagger = faceCount > 1 ? (k / (faceCount - 1)) * 0.45 : 0;
      const reveal = Math.max(0, Math.min(1, (facesOn - stagger) / 0.55));
      const ease = reveal * reveal * (3 - 2 * reveal);
      const front = Math.max(0, Math.min(1, (s[2] + 0.05) / 0.25));
      el.style.translate = `${s[0].toFixed(1)}px ${s[1].toFixed(1)}px`;
      el.style.opacity = (ease * front).toFixed(3);
      el.style.scale = (0.72 + 0.28 * ease).toFixed(3);
    });

    // Places: ground ones ride the globe, the rest orbit it.
    if (turning) this.orbitTurn += delta / 1000 / 90;
    const sat = this.satGeo.attributes.position as BufferAttribute;
    const hot = this.satGeo.attributes.aHot as BufferAttribute;
    let si = 0;
    const orbitR = 1.19;
    const laid: { el: HTMLElement; i: number; x: number; y: number; behind: boolean }[] = [];
    this.places.forEach((pl, i) => {
      let s: [number, number, number] | null;
      if (pl.kind === 'ground') {
        s = this.project(dir(pl.lon!, pl.lat!, this.v), true);
      } else {
        const a = (pl.angle! / 360 + this.orbitTurn) * Math.PI * 2;
        // A steep ring, close to a polar orbit seen from the side.
        this.v.set(Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR);
        this.v.applyAxisAngle(X_AXIS, 0.42).applyAxisAngle(Z_AXIS, 1.0);
        sat.setXYZ(si, this.v.x, this.v.y, this.v.z);
        hot.setX(si, i === this.hoverSat ? 1 : 0);
        si++;
        s = this.project(this.v, false);
        if (s) s[2] = this.v.z > 0 || Math.hypot(this.v.x, this.v.y) > 1.12 ? 1 : -1;
      }
      if (!s) return;
      // Keep every label on screen and clear of the top corner bar.
      const x = Math.min(s[0], this.w - (this.widths[i] ?? 0) - 12);
      const y = Math.max(84, Math.min(s[1], this.h - 24));
      laid.push({ el: pl.el, i, x, y, behind: s[2] < 0 });
    });
    // Where the ring turns edge-on, labels bunch up. Push each one below any
    // label it would overlap, so every link stays a whole target.
    laid.sort((a, b) => a.y - b.y);
    laid.forEach((cur, k) => {
      if (cur.el.dataset.quiet) return;
      const cw = this.widths[cur.i] ?? 0;
      const ch = this.heights[cur.i] ?? 0;
      for (let j = 0; j < k; j++) {
        const prev = laid[j];
        if (prev.el.dataset.quiet) continue;
        const pw = this.widths[prev.i] ?? 0;
        if (prev.x >= cur.x + cw + 4 || cur.x >= prev.x + pw + 4) continue;
        const clear = prev.y + ((this.heights[prev.i] ?? 0) + ch) / 2 + 4;
        if (cur.y < clear) cur.y = clear;
      }
    });
    laid.forEach(({ el, x, y, behind }) => {
      el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      el.dataset.behind = behind ? 'true' : 'false';
      el.style.zIndex = behind ? '1' : '3';
    });
    sat.needsUpdate = true;
    hot.needsUpdate = true;
    this.satGeo.setDrawRange(0, si);

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.rig) {
      this.renderer.clearDepth();
      this.renderer.render(this.rig.scene, this.rig.camera);
    }
  }

  destroy() {
    gsap.ticker.remove(this.tick);
    removeEventListener('pointermove', this.onGlobalMove);
    this.ro.disconnect();
    this.rig?.destroy();
    this.renderer.dispose();
  }
}

export { COHORT, TEAMS, WORLD_H };
