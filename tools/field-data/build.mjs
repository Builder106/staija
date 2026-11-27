#!/usr/bin/env node
// Builds src/field/fieldData.json, the data behind the field.
//
// People layer: one dot per million people, from each country's total
// population (World Bank SP.POP.TOTL, source UN World Population
// Prospects), scattered at random with a fixed seed inside the country's
// Natural Earth border. Every country gets at least one dot.
// Opportunity layer: researchers in R&D per million people (World Bank
// SP.POP.SCIE.RD.P6, source UNESCO Institute for Statistics), latest year
// from 2012 on. Countries without a figure keep `rd: null`.
//
// No figure is typed by hand. Run with: node tools/field-data/build.mjs
// Downloads go to a temp folder; only the JSON is written to the repo.

import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'src', 'field', 'fieldData.json');
const CACHE = join(tmpdir(), 'staija-field-data');
mkdirSync(CACHE, { recursive: true });

const NE_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson';
const WB = (indicator, from) =>
  `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000&date=${from}:2025`;

// African Union member states with World Bank codes, plus Western Sahara,
// which Natural Earth draws separately and the World Bank does not cover.
const AFRICA = `DZA AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COD COG CIV DJI EGY GNQ ERI SWZ
ETH GAB GMB GHA GIN GNB KEN LSO LBR LBY MDG MWI MLI MRT MUS MAR MOZ NAM NER NGA RWA STP SEN
SYC SLE SOM ZAF SSD SDN TZA TGO TUN UGA ZMB ZWE`.split(/\s+/);
// Natural Earth codes that belong to a World Bank country.
const NE_ALIAS = { SOL: 'SOM', SDS: 'SSD', SAH: 'ESH' };
// Short forms where Natural Earth's long name is a formal title.
const NAME = { ESH: 'Western Sahara', CPV: 'Cabo Verde', SWZ: 'Eswatini' };

async function cached(name, url) {
  const file = join(CACHE, name);
  if (!existsSync(file)) {
    const res = await fetch(url, { headers: { 'user-agent': 'field-data-build' } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

function latest(rows) {
  const out = {};
  for (const r of rows) {
    if (r.value === null) continue;
    const prev = out[r.countryiso3code];
    if (!prev || Number(r.date) > prev.year) {
      out[r.countryiso3code] = { value: r.value, year: Number(r.date) };
    }
  }
  return out;
}

// Lambert azimuthal equal-area, centred on Africa.
const RAD = Math.PI / 180;
const LON0 = 17 * RAD;
const LAT0 = 2 * RAD;
function project([lon, lat]) {
  const l = lon * RAD - LON0;
  const p = lat * RAD;
  const k = Math.sqrt(2 / (1 + Math.sin(LAT0) * Math.sin(p) + Math.cos(LAT0) * Math.cos(p) * Math.cos(l)));
  return [k * Math.cos(p) * Math.sin(l), -k * (Math.cos(LAT0) * Math.sin(p) - Math.sin(LAT0) * Math.cos(p) * Math.cos(l))];
}

// South Africa's Prince Edward Islands sit near 46°S and would stretch the
// frame; nobody lives there, so polygons wholly south of 40°S are dropped.
function polygonsOf(geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polys
    .filter(([outer]) => outer.some(([, lat]) => lat > -40))
    .map((rings) => rings.map((ring) => ring.map(project)));
}

// Douglas-Peucker, for the faint land shape drawn under the dots.
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  let maxD = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
    if (d > maxD) [maxD, index] = [d, i];
  }
  if (maxD <= tolerance) return [points[0], points[points.length - 1]];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}
function toPath(polys) {
  return polys
    .flatMap((rings) =>
      rings.map((ring) => {
        // A closed ring starts and ends on the same point, so split it at
        // the point farthest from the start and simplify each half.
        const open = ring.slice(0, -1);
        let far = 0;
        open.forEach(([x, y], i) => {
          if (Math.hypot(x - open[0][0], y - open[0][1]) > Math.hypot(open[far][0] - open[0][0], open[far][1] - open[0][1])) far = i;
        });
        const pts = far === 0 ? open : [
          ...simplify(open.slice(0, far + 1), 0.9).slice(0, -1),
          ...simplify([...open.slice(far), open[0]], 0.9).slice(0, -1),
        ];
        return pts.length < 3 ? '' : 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
      }),
    )
    .join('');
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPolys(x, y, polys) {
  return polys.some(([outer, ...holes]) => inRing(x, y, outer) && !holes.some((h) => inRing(x, y, h)));
}

// mulberry32: small, seeded, reproducible.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function polysArea(polys) {
  const ringArea = (r) => Math.abs(r.reduce((s, [x, y], i) => {
    const [x2, y2] = r[(i + 1) % r.length];
    return s + x * y2 - x2 * y;
  }, 0)) / 2;
  return polys.reduce((s, [outer, ...holes]) => s + ringArea(outer) - holes.reduce((h, r) => h + ringArea(r), 0), 0);
}

// Random points inside the country, spread by best-candidate sampling so
// two dots of one country rarely sit on top of each other.
function scatter(polys, n, random) {
  const xs = polys.flatMap(([outer]) => outer.map((p) => p[0]));
  const ys = polys.flatMap(([outer]) => outer.map((p) => p[1]));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sample = () => {
    for (let tries = 0; tries < 200000; tries++) {
      const x = x0 + random() * (x1 - x0);
      const y = y0 + random() * (y1 - y0);
      if (inPolys(x, y, polys)) return [x, y];
    }
    throw new Error('no point found inside polygon');
  };
  const pts = [];
  for (let i = 0; i < n; i++) {
    let best = null;
    let bestD = -1;
    for (let c = 0; c < 10; c++) {
      const p = sample();
      const d = pts.reduce((m, q) => Math.min(m, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2), Infinity);
      if (d > bestD) [best, bestD] = [p, d];
    }
    pts.push(best);
  }
  return pts;
}

const ne = await cached('ne_50m_admin_0_countries.geojson', NE_URL);
const pop = latest((await cached('pop.json', WB('SP.POP.TOTL', 2015)))[1]);
const rdRows = (await cached('rd.json', WB('SP.POP.SCIE.RD.P6', 2012)))[1];
const rd = latest(rdRows);
const world = rd.WLD;

// Merge Natural Earth features by World Bank code.
const shapes = {};
for (const f of ne.features) {
  const code = NE_ALIAS[f.properties.ADM0_A3] ?? f.properties.ADM0_A3;
  if (!AFRICA.includes(code) && code !== 'ESH') continue;
  shapes[code] ??= { name: f.properties.NAME_LONG, iso2: f.properties.ISO_A2_EH, polys: [] };
  if (code === f.properties.ADM0_A3) shapes[code].name = NAME[code] ?? f.properties.NAME_LONG;
  shapes[code].polys.push(...polygonsOf(f.geometry));
}
const missing = AFRICA.filter((c) => !shapes[c]);
if (missing.length) throw new Error(`no Natural Earth shape for ${missing.join(', ')}`);

// Fit the projected continent into a 1000-wide viewBox.
const all = Object.values(shapes).flatMap((s) => s.polys.flatMap(([outer]) => outer));
const minX = Math.min(...all.map((p) => p[0]));
const maxX = Math.max(...all.map((p) => p[0]));
const minY = Math.min(...all.map((p) => p[1]));
const maxY = Math.max(...all.map((p) => p[1]));
const PAD = 12;
const scale = (1000 - 2 * PAD) / (maxX - minX);
const height = Math.ceil((maxY - minY) * scale + 2 * PAD);
const fit = ([x, y]) => [PAD + (x - minX) * scale, PAD + (y - minY) * scale];
for (const s of Object.values(shapes)) s.polys = s.polys.map((rings) => rings.map((r) => r.map(fit)));

const random = rng(20231115);
const codes = Object.keys(shapes).sort();
const countries = [];
const dots = [];
for (const code of codes) {
  const s = shapes[code];
  const p = pop[code] ?? null;
  // Western Sahara has no World Bank total; it is under one million
  // people, so it takes the minimum of one dot.
  const n = Math.max(1, Math.round((p?.value ?? 0) / 1e6));
  const pts = scatter(s.polys, n, random);
  const ci = countries.length;
  for (const [x, y] of pts) dots.push([+x.toFixed(1), +y.toFixed(1), ci]);
  const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  countries.push({
    code,
    iso2: s.iso2,
    name: s.name,
    pop: p ? Math.round(p.value) : null,
    popYear: p?.year ?? null,
    rd: rd[code] ? Math.round(rd[code].value) : null,
    rdYear: rd[code]?.year ?? null,
    dots: n,
    cx: +cx.toFixed(1),
    cy: +cy.toFixed(1),
    area: +polysArea(s.polys).toFixed(0),
    path: toPath(s.polys),
  });
}

// Label anchors in open ocean, projected the same way as the dots.
const anchors = {
  stepup: fit(project([3.5, -1.5])),
  dynamerge: fit(project([-13, -14])),
};
for (const k of Object.keys(anchors)) anchors[k] = anchors[k].map((v) => +v.toFixed(1));

const data = {
  meta: {
    fetched: new Date().toISOString().slice(0, 10),
    peoplePerDot: 1e6,
    placement: 'One dot per million people, placed at random inside each country (fixed seed).',
    projection: 'Lambert azimuthal equal-area, centred on 17°E 2°N',
    worldRd: world ? { value: Math.round(world.value), year: world.year } : null,
    sources: [
      {
        id: 'pop',
        label: 'Population, total (SP.POP.TOTL)',
        origin: 'United Nations, World Population Prospects',
        via: 'World Bank, World Development Indicators',
        url: 'https://data.worldbank.org/indicator/SP.POP.TOTL',
        licence: 'CC BY 4.0',
      },
      {
        id: 'rd',
        label: 'Researchers in R&D (per million people) (SP.POP.SCIE.RD.P6)',
        origin: 'UNESCO Institute for Statistics',
        via: 'World Bank, World Development Indicators',
        url: 'https://data.worldbank.org/indicator/SP.POP.SCIE.RD.P6',
        licence: 'CC BY 4.0',
      },
      {
        id: 'borders',
        label: 'Admin 0 countries, 1:50m',
        origin: 'Natural Earth',
        url: 'https://www.naturalearthdata.com/',
        licence: 'Public domain',
      },
    ],
  },
  viewBox: [1000, height],
  anchors,
  countries,
  dots,
};

writeFileSync(OUT, JSON.stringify(data) + '\n');
const withRd = countries.filter((c) => c.rd !== null).length;
console.log(
  `${dots.length} dots, ${countries.length} countries, ${withRd} with a research figure, viewBox 1000x${height}, ${(JSON.stringify(data).length / 1024).toFixed(1)} KB`,
);
