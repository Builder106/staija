# JOURNAL: STAIJA

> random notes on decisions, pivots, bugs, and whatever else is worth remembering later.
> newest stuff at the top.

## 2026-12-08: staging deploys on every push, prod still waits on CI #decision

Vercel deploys `staging` immediately on push now (since that's where we inspect changes behind Vercel login), while `main` keeps its CI-gated deploy hook.

## 2026-11-30: replaced the flat field map with a three.js population globe #pivot #decision

the 11-27 flat map still read too much like a normal website (top bar, scrolling sheet, legend footer). rebuilt the public site as a single three.js globe of 8,198 dots (1 dot = 1M people across 175 countries from World Bank + Natural Earth via `tools/field-data/globe.mjs`), each with an amber stalk for researchers per million under a 1,652 world-average shell (linear scale, so Nigeria at 22 barely leaves the crust while South Korea at 9,472 towers).

people and research stay separate layers so no person dot gets dimmed, and navigation orbits the globe itself with an Index corner escape hatch. inner views (StepUp manuscript, Dynamerge tracks, Find, forms) still need updating next.

## 2026-11-27: rebuilt the public site as a field of people and removed fake forms #decision

first rebuilt public pages around a dot-density map of Africa (1M people/dot + UNESCO researchers/M halos, dropping an earlier aso-oke cloth idea as too close to MicroMatch's quilt). stripped all "lab" claims since STAIJA scholars use their own laptops, and replaced fake RSVP/Contact/Get involved forms (which pretended to succeed without sending anything!) with calendar export and `contact@staija.org`.

## 2026-10-31: switched StepUp manuscript to two columns and stripped template tells #decision

`ManuscriptSheet` was height-capped and shrinking text down to 8-9px, so it renders two columns above 26rem width (~11-12px) and stacks on phones. also rebuilt both program pages around scroll-linked drawings (`ManuscriptSheet` + 632-dot `ContinentMap` via GSAP), put the Pan-African flag colors in "Africa's", collapsed empty home Stories/Events placeholders (~800px of blank space!), and fixed `Container` ignoring custom `max-w-*` classes on 85 call sites because the 1200px default sorted last.

## 2026-10-24: verified full v1.3 LMS, streaming AI tutor, whiteboard, email, and quizzes on staging #verification #implementation

verified the complete learner and mentor flows end to end on `staging.staija.org`:
- streaming `askLmsTutor` (`response.sendChunk`) with persistent `tutor_sessions`, JSXGraph interactive geometry cards (parsed safely without `eval`/`Function`), and mentor whiteboard annotations via `saveTutorAnnotation`.
- assignment PDF upload -> mentor grading -> live session scheduling -> RFC 5545 iCalendar exports (15m/24h alarms, 75-octet folding).
- quiz gating (`submitQuiz` with App Check + server-only Firestore answer keys synced via `tools/lms-seed/`).
- fixed staging Mailgun 401s by syncing Secret Manager (`mg.staija.org`, `STAGING_EMAIL_ALLOWLIST` intact) and fixed `getMentorStudentProfiles` Firestore permission failures + UTC cohort date shifts across US timezones.

## 2026-10-21: replaced dead Groq model ID and isolated outline writes by project #incident #security

staging course outliner broke with `model_not_found` for `llama-3.3-70b-versatile`, switched the outliner, media assistant, and tutor to `openai/gpt-oss-120b`. also caught the outliner defaulting to Contentful `master` when `env` was omitted (could've written staging drafts straight into prod!) and locked it strictly to the caller's Firebase project.

## 2026-10-19: fixed production CSP blocking Google sign-in and Analytics #fix #incident

Google sign-in on `staija.org` failed with "Sign-in was cancelled" because our 09-15 staging fix only allowed `staija-staging.firebaseapp.com` in `frame-src`, blocking prod's `staija.firebaseapp.com` auth iframe :/ added both domains plus GA4 / Performance Monitoring hosts, and dropped the name-only `trusted-types` rule (without `require-trusted-types-for`, it broke nothing except flooding the console rejecting Vue/reCAPTCHA/Firebase policies).

also restored the original 10 gallery PNGs from `f32c10e` after September's simplified avatar versions had leaked into Settings, and added `npm run blog:draft` (finding `contentful-management` 12 broke our shared default client import).

## 2026-09-20: promoted layered avatars (VTracer), cleared bundle warnings, and merged Dependabot #implementation #maintenance

reconciled Dependabot #114-119, swapped Potrace for pinned VTracer (after an earlier VTracer pass plateaued on facial detail, regenerated `poster-cutout-detail` cleanly), switched Lottie to the SVG-only light player, and dropped source maps from normal builds (cutting `dist` from 54.8 MB to 27.6 MB). also kept legacy `tools/avatars/provenance/legacy-whole-portraits.v1.json` for reproducibility.

## 2026-09-15: fixed staging Google popup COOP, closed fake newsletter, and split QA suites #fix #decision

changed staging COOP from `same-origin` to `same-origin-allow-popups` with Google OAuth CSP origins so Firebase popups work, exported `subscribeNewsletter`, and made newsletter forms fail closed when `VITE_NEWSLETTER_ENDPOINT` is unset instead of faking success. also split public headless Playwright QA (blocking all network calls to Firebase/Mailgun) from manual demo recording.

## 2026-08-27: fast-forwarded staging, fixed font/clipboard bugs, and dropped @dicebear/core #milestone #decision

fixed homepage `Agu Display` font-swap (`Georgia` fallback), added a manual-copy fallback when Clipboard API denies writes, removed the last Vue `any` shim, and ported the social cut (28s) + trailer (36s) to HyperFrames.

also dropped `@dicebear/core` completely after v10 broke the build twice: turns out the whole package was just doing `hash(seed) % PORTRAITS.length`, replaced it with a 10-line djb2 hash in `style.ts` :)

## 2026-05-25: bootstrapped staging.staija.org and caught three prod/security traps #milestone #incident

stood up `staija-staging` (Firebase + Functions + Vercel `staging` branch, sharing `mg.staija.org` behind `STAGING_EMAIL_ALLOWLIST` with Gmail dot/`+tag` normalization, plus a pre-window real-mode reCAPTCHA soak plan since debug mode hides real App Check bugs).

caught three real traps during setup:
1. dropped `VITE_` from `VITE_CONTENTFUL_MANAGEMENT_TOKEN` so Vite can never inline a write token into browser JS.
2. discovered `resolveReferrerName` was exported in source yet never deployed to prod (referral personalization on `/stay-connected` had been broken silently since launch!).
3. noted `functions/src/emailTemplates.ts` still hardcodes `https://staija.org` links even on staging emails.

## 2026-05-03: App Check debug token shipped to prod and analytics was dead #incident

prod 403'd every Firebase call because Vercel built with `import.meta.env.DEV` truthy, sending debug App Check tokens to production reCAPTCHA! gated debug mode strictly on `window.location.hostname`. also found analytics/perf monitoring had been a no-op because the code checked `import.meta.env.NODE_ENV` (doesn't exist in Vite!).

## 2026-05-02: shipped LMS walking skeleton, auto-elevate @staija.org, and stripped fake launch stats #milestone #decision

shipped LMS Phase 1 (6 App Check callables, round-robin mentor assignment, client writes denied by Firestore rules) and separated strict role identity checks from capability checks after admins rendered every dashboard section at once. to recognize teammates without Google Workspace (since STAIJA mail is on IONOS), Firestore rules auto-elevate verified `@staija.org` accounts once they recieve and click the Firebase verification email.

before launch, stripped all fabricated placeholder stats (240 scholars -> real ~100 reached / ~200 talk attendees), fake leadership bios ("Former researcher at MIT"), and fake advisors, killed the ~6,900-line parallel Firestore CMS in favor of Contentful, moved from Deno to npm, gated Paystack donations behind `donationsEnabled = false`, and un-exported functions missing secrets (since Firebase `defineSecret()` fails deploy even for unused exports).

## 2026-05-01: redesign overhaul (M1-M5) and real architecture wakeup #milestone

after waking up from 6 months dormant in March (splitting a 1,370-line `firebase.ts` into services and blocking mount until Auth resolves), merged `feature/ui-overhaul` (net -2,300 lines, paper/ink system, wrapping legacy CSS in `@layer legacy` so unscoped `.grid-cols-*` stopped overriding Tailwind), plus Contentful webhooks, donations scaffolding, autosave, and Mailgun confirmations.

## 2025-08-25: origin prototype for StepUp + Dynamerge #milestone

initial Vue 3 + Vite prototype setting the two-program shape (StepUp Scholars and Dynamerge) and the violet-to-sky accent. also noted ongoing \$500 PCSE Campus Ambassador microgrant (`docs/NVA/Kit-Execution.md`), gated Paystack checklist, and paused `tools/tag_potrait.py` layered-avatar experiment.
