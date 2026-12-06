#!/usr/bin/env node
// Full-body StepUp-style students for the globe, in the same flat style as
// the avatar portraits (tools/avatars/prompts.ts STYLE_ANCHOR), generated
// through Hugging Face FLUX (needs HF_TOKEN; paid per image).
// Output: tools/people/raw/<name>.png. Existing files are skipped.
// Run: node tools/people/generate.mjs [--force] [--seed-offset N]

import 'dotenv/config';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'raw');
mkdirSync(OUT, { recursive: true });
const force = process.argv.includes('--force');
const off = Number(process.argv[process.argv.indexOf('--seed-offset') + 1]) || 0;

const STYLE =
  'STRICT FLAT 2D VECTOR ILLUSTRATION, editorial poster style, NOT 3D, NOT photorealistic, bold clean solid color shapes only, at most one tonal step for shading (no gradients, no soft transitions), harmonious limited palette, simple outline definition where needed, FULL BODY from head to shoes, one person only, subject centered with empty space around, plain flat pure white background #FFFFFF, no floor, no shadow, no text, no logos, no watermarks';
const NEGATIVE =
  '3D render, photorealistic, gradient, soft shading, realistic shadows, drop shadow, floor shadow, background scenery, laboratory, lab equipment, test tubes, multiple people, cropped feet, cropped head, anime, chibi, caricature, exaggerated proportions, text, watermark, blurry';

const PEOPLE = [
  ['coat-braids', 'a young African woman STEM student, age 17, long box braids with small gold beads, deep brown skin, white lab coat open over a mustard yellow t-shirt, dark trousers, white sneakers, standing and holding an open laptop in both hands, looking at the screen with a soft smile'],
  ['coat-glasses-sitting', 'a young African man STEM student, age 18, short twists, round gold-rim glasses, medium brown skin, white lab coat over a slate grey t-shirt, sitting cross-legged on the ground typing on a laptop resting on his knees, focused expression'],
  ['coat-gele-wave', 'a young African woman STEM student, age 19, purple headwrap with small mustard yellow polka dots, gold hoop earrings, deep brown skin, white lab coat over a green top, dark trousers, standing, one hand raised in a friendly wave, a closed laptop tucked under the other arm, warm smile'],
  ['locs-laptop-sitting', 'a young African man student, age 17, shoulder-length locs, deep brown skin, olive green t-shirt, dark jeans, sneakers, sitting with knees up and a laptop balanced on his knees, relaxed and curious expression'],
  ['coat-hijab-laptop', 'a young African woman STEM student, age 18, emerald green hijab, warm brown skin, white lab coat over a lilac top, long dark skirt, flat shoes, standing and holding an open laptop turned outward, confident expression'],
  ['coat-afro-notebook', 'a young African woman STEM student, age 16, big round afro, medium brown skin, white lab coat over a coral pink t-shirt, dark trousers, sneakers, standing holding a laptop against her chest with one arm and pointing upward with the other hand, excited expression'],
];

for (const [name, subject] of PEOPLE) {
  const file = join(OUT, `${name}.png`);
  if (existsSync(file) && !force) continue;
  let seed = off;
  for (const ch of name) seed = ((seed << 5) - seed + ch.charCodeAt(0)) | 0;
  if (!process.env.HF_TOKEN) throw new Error('HF_TOKEN is not set');
  // Hugging Face router to fal-ai FLUX.1-dev, synchronous, so the image
  // comes back in this response.
  const res = await fetch('https://router.huggingface.co/fal-ai/fal-ai/flux/dev', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.HF_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      prompt: `${STYLE}. SUBJECT: ${subject}. Avoid: ${NEGATIVE}`,
      image_size: { width: 832, height: 1216 },
      seed: Math.abs(seed) % 100000,
      num_inference_steps: 32,
      guidance_scale: 4,
      sync_mode: true,
    }),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`);
  const out = await res.json();
  const src = out.images[0].url;
  const img = src.startsWith('data:')
    ? Buffer.from(src.slice(src.indexOf(',') + 1), 'base64')
    : Buffer.from(await (await fetch(src)).arrayBuffer());
  writeFileSync(file, img);
  console.log('ok', name);
}
