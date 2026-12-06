# STAIJA Design System

Companion to `design-tokens.json` (W3C DTCG format). The JSON holds values; this file holds intent — read both before generating or reviewing UI.

## Public site: the equation

Concept card (2026-11-30, replaces the flat field):

- Idea: every person on Earth as a dot, and every country's researchers rising from its people as amber stalks. Africa stays nearly flat under a shell at the world figure. STAIJA exists to close that gap.
- Metaphor: one globe in space. The site is the globe; pages are places on it or in orbit around it.
- Signature: clause two of the home sentence. Stalks grow in a wave from the tallest countries outward and the world shell fades in. Europe, East Asia and North America bristle while Africa stays almost flat.
- Motion verb: orbit and rise. The camera flies on `expo.inOut`; stalks rise; threads draw.
- Structure: no navbar, sheet, card or footer. Programs are pinned to the ground where their students live (StepUp over Nigeria, Dynamerge over the continent). Every other page is a satellite on a steep orbit. Text is set straight into the space on the left (desktop) or scrolls up under a globe window (phone). Two corner links stay: STAIJA (home) and Index.
- Escape hatch: `/index` lists every place, every African country's figures and the full sources. Without WebGL, the places render as a plain link list.

Rules:

- Figures come only from `tools/field-data/build.mjs` (Africa, the Index table) and `tools/field-data/globe.mjs` (the globe, every country). Never type a figure by hand. Stalk height is linear in researchers per million, so the gap is drawn as it is.
- People dots are never dimmed and never change; research is a separate layer (the stalks). No stalk means no figure since 2012.
- Cohort dots, mentor threads and Dynamerge teams are illustrations, and the readout says so on each place.
- STAIJA has no labs. No thread or caption may end at a lab.
- Art direction (2026-11-30, second pass): the flat-vector language of the StepUp hero Lottie and the avatar portraits. Ground is deep brand violet with a faint adire tile (`src/field/adire.svg`, Yoruba indigo resist-dye motifs: circles, dot rows, zigzags, spirals). The sea is a flat-shaded sphere in three blocked violet planes printed with the same tile. People are warm white dots; research stalks and threads are mustard and fade in from the base so short stalks never tint a country. In clause three and on StepUp, ten portraits rise on threads from cohort dots. The public site is dark violet only. Display type is Madimi One, text is IBM Plex Sans. Tokens are the `--f-*` variables in `src/field/field.css`.
- Engine: `src/field/globe.ts` (three.js on GSAP's ticker, no own rAF). Vue binding and places: `src/field/GlobeStage.vue`. Reduced motion: no spin, no drag return, and every move jumps.
- Dashboards, the LMS, admin and the application form keep `DefaultLayout` and the tokens below.

## Theming model

Light/dark is driven by `[data-theme="dark"]`on`<html>`, not a class — this keeps the three-state model (light/dark/system) explicit and lets the pre-mount init script in `index.html` set it before Vue mounts.

- Themed tokens (`color.paper`, `color.ink`, `color.surface`) flip between light/dark values automatically — components consuming them (`bg-paper`, `text-ink`, `border-ink/10`) need no per-call-site dark variant.
- `*-static` tokens (`color.paper-static`, `color.ink-static`) never flip. Use them only for surfaces that are intentionally dark or light regardless of theme — e.g. the ProgramDetailView-family heroes, SiteFooter, LocaleSwitcher popover.
- `color.surface` is the "elevated card" token. Use it, not literal white, on neutral cards — but keep literal white on gradient overlays and buttons that must stay white regardless of theme.

## Typography

| Token | Face | Use |
| --- | --- | --- |
| `font-display` | IBM Plex Sans | Headings only |
| `font-sans` | Inter | Body |
| `font-mono` | IBM Plex Mono | Data labels, slugs |
| `font-accent-african` | Madimi One | Program wordmarks (Dynamerge hero) — one weight (400) |
| `font-accent-african-secondary` | Ojuju | Short labels only (eyebrows, stat callouts) at wght=500 — too heavy at hero/headline scale |
| `font-accent-african-tertiary` | Agu Display | Single-word wordmark-scale accents only — currently the homepage hero's lead word ("Africa's" in`home.hero.headline`). Instanced at a single static weight even though the source ships a variable axis, so treat it as fixed-weight — don't reach for it outside a standalone word at display size |
| `font-mono-african` | STAIJA Tac Mono | In-house re-metriced Tac One variant; treat as the house mono face wherever`font-mono` would otherwise go on African-program surfaces |

Full derivation and OFL compliance notes for the two African-designed faces live in `docs/TYPOGRAPHY-SYSTEM.md`.

## Decorative hover-swap interactions

The homepage hero's "Africa's" and "scientist-leaders" pop out on hover/focus and are replaced by a matching graphic (an Africa-continent silhouette masked from the public-domain BlankMap-Africa.svg; a row of lucide science icons) that pops in with a slight overshoot bounce. Two rules for reusing this pattern elsewhere:

- **Gate to real hover devices**: wrap the trigger rules in `@media (hover: hover) and (pointer: fine)`. Touch browsers often fake `:hover`on the first tap without clearing it until the user taps elsewhere — for a`tabindex`-focusable decorative swap, that can pop text to `opacity: 0` and leave it stuck invisible. There's no touch equivalent worth building for a flourish like this, so touch devices should just render the plain static text.
- **Size pop-in graphics in `em`, not `%`**, when absolutely positioning inside an inline text wrapper. The wrapper's height is `auto`(just the line-height of the text), and percentage heights resolve to`0` against an auto-height containing block — silently producing a zero-size, invisible element.

## Detail view architecture

Program detail pages are split by content shape, not shared through one generic template: `StepUpDetailView` and `DynamergeDetailView` are separate components. Each is organized around one drawing of what the program produces, held in view on desktop while the schedule scrolls beside it, and repeated per step on phones:

- StepUp: `ManuscriptSheet`, the paper a scholar leaves with, which gains its methods, data figure, abstract, and submission stamp month by month.
- Dynamerge: `ContinentMap`, a dot map of Africa generated from `public/images/africa-mask.svg` (`africaDots.ts`), lit in Week 1, tinted by track in Week 2, linked into teams in Week 3, and drawn to one demo-day point in Week 4.

FAQ answers sit beside the month or week that raises the question; there is no FAQ accordion or closing CTA banner. Motion on these two pages is GSAP (ScrollTrigger and SplitText) with native scroll, and every ease and range lives in `src/components/programs/programMotion.ts`. When adding a new program type, give it its own drawing; don't force it into either existing view or resurrect a shared `ProgramDetailView`.

Every detail view's `<style scoped>`block opens with a one-line stamp recording its allegiance to this file, e.g.`/*design-system: DESIGN.md · detail-view: sprint register (see note vs. StepUpDetailView)*/`. This is what lets an audit (or another contributor) tell at a glance whether a page is intentionally following the system rather than having drifted from it — add the stamp to any new detail view, and update it if the view's register changes.

## Rules (apply these without being asked)

- **No live/status indicators.** No pulsing dots, "live" badges, or other real-time-status affordances. State the fact in plain text (e.g. "Applications open" as text, not a green ping dot next to it).
- **No middle-dot (`·`) separators** between short UI labels (e.g. ~~"Pan-African · 4 weeks · Fully funded"~~). For a rendered divider between sibling elements, use a real thin vertical-rule element, not a punctuation glyph. For plain-text joins in data/computed labels, use `|`.
- **No left accent rail on cards** — no colored vertical stripe down a card's left edge standing in for a real border/background. Use a full border, a background tint, a top rule, or nothing.
- **No pill-shaped stat badges** — stat rows use plain typographic hierarchy, not pills.

## Semantic color usage

- `color.brand.violet`/`color.brand.sky`: brand gradient anchors — nav, hero, footer, focus rings, hairline stripes, and `UiButton`'s `gradient` variant (the established primary-submit-CTA pattern: Donate, Sign Up, Sign In, Apply, Invite Accept). Not for arbitrary one-off accents outside these.
- `color.ink` at reduced opacity (`opacity.wash-ink-6`, `opacity.hairline-ink`) for dividers and subtle washes — never a hardcoded gray literal.
- Focus rings: `opacity.focus-ring-brand`(violet) on paper/light surfaces,`opacity.focus-ring-inverse` (white) on gradient/dark surfaces — pick by surface, not by component type.
- Placeholders inside `.brand-surface`inputs/textareas:`color.ink`at`opacity.placeholder-ink` (45%), not the browser default gray, which reads near-invisible in dark mode.

## Accessibility

- Dark-mode `ink`(#F0F4F8) was chosen over a slightly dimmer candidate (#E5EAF0) specifically to keep`text-ink/50` at ~5.0:1 (AA) instead of ~4.4:1 (AA-borderline). Don't dim this token further without re-checking contrast at the /50 and /60 opacity steps, which are used for faded text throughout.
- `prefers-reduced-motion: reduce`collapses all`.brand-surface`animations/transitions to ~0 — any new animated component under`.brand-surface` inherits this for free; don't bypass it with an inline style or a component-scoped transition outside that selector.

## Radii

`radius.xl`(12px) and`radius.2xl`(16px) cover standard card/button rounding.`radius.full` (9999px) is for pills and the scrollbar thumb only — not for the stat-badge pattern disallowed above.
