#!/usr/bin/env node
// Builds src/field/globeData.json, the data behind the globe.
//
// Same rules as build.mjs, for every country on Earth: one dot per
// million people (World Bank SP.POP.TOTL, source UN World Population
// Prospects), scattered with a fixed seed inside the country's Natural
// Earth border, in longitude and latitude. Researchers in R&D per million
// people (SP.POP.SCIE.RD.P6, UNESCO Institute for Statistics), latest year
// from 2012 on; countries without a figure keep `rd: null`.
//
// No figure is typed by hand. Run with: node tools/field-data/globe.mjs

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'src', 'field', 'globeData.json');
const CACHE = join(tmpdir(), 'staija-field-data');
mkdirSync(CACHE, { recursive: true });

const NE_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson';
const WB = (indicator, from) =>
  `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000&date=${from}:2025`;

const AFRICA = new Set(
  `DZA AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COD COG CIV DJI EGY GNQ ERI SWZ ETH GAB GMB GHA
GIN GNB KEN LSO LBR LBY MDG MWI MLI MRT MUS MAR MOZ NAM NER NGA RWA STP SEN SYC SLE SOM ZAF SSD
SDN TZA TGO TUN UGA ZMB ZWE ESH`.split(/\s+/),
);
const NE_ALIAS = { SOL: 'SOM', SDS: 'SSD', SAH: 'ESH', KOS: 'XKX', PSX: 'PSE' };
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
    if (!prev || Number(r.date) > prev.year) out[r.countryiso3code] = { value: r.value, year: Number(r.date) };
  }
  return out;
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
const inPolys = (x, y, polys) => polys.some(([o, ...h]) => inRing(x, y, o) && !h.some((r) => inRing(x, y, r)));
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
// Area-weighted pick of a polygon, then rejection sampling inside it, so
// dots land on the mainland in proportion to land, not on every islet.
function ringArea(r) {
  return Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0)) / 2;
}
function scatter(polys, n, random) {
  const areas = polys.map(([o]) => ringArea(o) * Math.cos((o[0][1] * Math.PI) / 180));
  const total = areas.reduce((a, b) => a + b, 0);
  const sample = () => {
    let t = random() * total;
    let k = 0;
    while (k < polys.length - 1 && (t -= areas[k]) > 0) k++;
    const [outer] = polys[k];
    const xs = outer.map((p) => p[0]);
    const ys = outer.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let tries = 0; tries < 200000; tries++) {
      const x = x0 + random() * (x1 - x0);
      const y = y0 + random() * (y1 - y0);
      if (inPolys(x, y, [polys[k]])) return [x, y];
    }
    return outer[0];
  };
  const pts = [];
  for (let i = 0; i < n; i++) {
    let best = null;
    let bestD = -1;
    for (let c = 0; c < 8; c++) {
      const p = sample();
      let d = Infinity;
      for (const q of pts) d = Math.min(d, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2);
      if (d > bestD) [best, bestD] = [p, d];
    }
    pts.push(best);
  }
  return pts;
}

const ne = await cached('ne_50m_admin_0_countries.geojson', NE_URL);
const pop = latest((await cached('pop.json', WB('SP.POP.TOTL', 2015)))[1]);
const rd = latest((await cached('rd.json', WB('SP.POP.SCIE.RD.P6', 2012)))[1]);
const world = rd.WLD;

const shapes = {};
for (const f of ne.features) {
  const code = NE_ALIAS[f.properties.ADM0_A3] ?? f.properties.ADM0_A3;
  if (code === 'ATA') continue;
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  shapes[code] ??= { name: f.properties.NAME_LONG, polys: [] };
  if (code === f.properties.ADM0_A3) shapes[code].name = NAME[code] ?? f.properties.NAME_LONG;
  shapes[code].polys.push(...polys);
}

const random = rng(20261130);
const codes = Object.keys(shapes).sort();
const countries = [];
const dots = [];
for (const code of codes) {
  const p = pop[code];
  const africa = AFRICA.has(code);
  if (!p && !africa) continue;
  const n = Math.max(1, Math.round((p?.value ?? 0) / 1e6));
  if (!africa && (p?.value ?? 0) < 5e5) continue;
  const pts = scatter(shapes[code].polys, n, random);
  const ci = countries.length;
  for (const [x, y] of pts) dots.push([+x.toFixed(2), +y.toFixed(2), ci]);
  const lon = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const lat = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  countries.push({
    code,
    name: shapes[code].name,
    africa,
    pop: p ? Math.round(p.value) : null,
    popYear: p?.year ?? null,
    rd: rd[code] ? Math.round(rd[code].value) : null,
    rdYear: rd[code]?.year ?? null,
    dots: n,
    lon: +lon.toFixed(2),
    lat: +lat.toFixed(2),
  });
}

writeFileSync(
  OUT,
  JSON.stringify({
    meta: {
      fetched: new Date().toISOString().slice(0, 10),
      peoplePerDot: 1e6,
      placement:
        'One dot per million people, placed at random inside each country (fixed seed). Countries under half a million people outside Africa are left out.',
      worldRd: world ? { value: Math.round(world.value), year: world.year } : null,
    },
    countries,
    dots,
  }) + '\n',
);
console.log(`${dots.length} dots, ${countries.length} countries, ${countries.filter((c) => c.rd !== null).length} with rd`);
