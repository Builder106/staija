<script setup lang="ts">
import { computed, ref, toRef } from 'vue';
import type { ProgramView } from '../../../services/programContent';
import { useStageReveal } from '../programMotion';

// The StepUp signature drawing: the manuscript a scholar leaves with,
// shown at the state it reaches by each point in the program. The section
// headings are there from the start, so the sheet reads as a paper waiting
// to be written; each stage fills in its sections.
//   0 before Month 1: masthead, title, authors, empty outline
//   1 Month 1: methods text
//   2 Months 2-4: Figure 1 data and the weekly check-in marks
//   3 Month 5: abstract, fitted line, results text
//   4 Month 6: symposium text and the submission stamp
// The text inside the sheet is the program's own copy, set small, and set
// the way a journal sets it: program facts go in the affiliation footnote.
const props = defineProps<{ program: ProgramView; stage: number }>();

const root = ref<HTMLElement | null>(null);
useStageReveal(root, toRef(props, 'stage'));

const affiliation = computed(() =>
  props.program.stats.map((s) => `${s.label.toLowerCase()} ${s.value}`).join('; '),
);

// Figure 1 is a sketch, not a result: a loose positive trend with noise,
// fixed so the drawing does not change between renders.
const POINTS: [number, number][] = [
  [18, 92],
  [26, 86],
  [31, 90],
  [38, 78],
  [44, 81],
  [49, 70],
  [55, 74],
  [61, 63],
  [66, 67],
  [72, 55],
  [77, 60],
  [83, 49],
  [88, 52],
  [94, 41],
  [99, 45],
  [105, 35],
  [111, 38],
  [117, 28],
  [123, 31],
  [129, 22],
];
const WEEKS = 13;
</script>

<template>
  <figure ref="root" class="manuscript" aria-hidden="true">
    <div class="sheet">
      <header class="running">
        <span>{{ program.name }} | manuscript in preparation</span>
        <span class="num">1</span>
      </header>

      <div class="title">Your research question</div>
      <div class="authors">You<sup>1</sup>, Your mentor<sup>2</sup></div>

      <section class="abstract">
        <div class="label">Abstract</div>
        <div class="ruled">
          <p data-stage="3">{{ program.pitch }}</p>
        </div>
      </section>

      <div class="cols">
        <div class="col">
          <section class="sec sec-methods">
            <div class="head"><span class="n">1</span>Methods</div>
            <div class="ruled">
              <p data-stage="1">{{ program.timeline[0]?.desc }}</p>
            </div>
          </section>

          <section class="sec sec-data">
            <div class="head"><span class="n">2</span>Data</div>
            <div class="ruled">
              <div data-stage="2">
                <p>{{ program.timeline[1]?.desc }}</p>
                <svg :viewBox="`0 0 ${WEEKS * 8} 10`" class="ticks">
                  <line
                    v-for="w in WEEKS"
                    :key="w"
                    :x1="w * 8 - 4"
                    :x2="w * 8 - 4"
                    y1="1"
                    y2="9"
                    stroke="currentColor"
                    stroke-width="1.4"
                  />
                </svg>
                <p class="note">One mark per mentor check-in.</p>
              </div>
            </div>
          </section>

          <section class="sec sec-results">
            <div class="head"><span class="n">3</span>Results</div>
            <div class="ruled">
              <p data-stage="3">{{ program.timeline[2]?.desc }}</p>
            </div>
          </section>
        </div>

        <div class="col">
          <section class="sec sec-figure">
            <svg viewBox="0 0 140 108" class="plot">
              <path d="M12 4 V98 H138" fill="none" stroke="currentColor" stroke-width="0.8" />
              <path
                v-for="t in 4"
                :key="t"
                :d="`M${12 + t * 30} 98 v3 M9 ${98 - t * 22} h3`"
                stroke="currentColor"
                stroke-width="0.8"
              />
              <circle
                v-for="([x, y], i) in POINTS"
                :key="i"
                data-stage="2"
                :cx="x"
                :cy="y"
                r="2.3"
                fill="none"
                stroke="#6a35e0"
                stroke-width="1.1"
              />
              <path
                data-stage="3"
                data-draw
                d="M14 94 L134 20"
                fill="none"
                stroke="#0e1217"
                stroke-width="1.3"
              />
            </svg>
            <p class="caption"><b>Figure 1.</b> Your original dataset, sketched.</p>
          </section>

          <section class="sec sec-symposium">
            <div class="head"><span class="n">4</span>Symposium</div>
            <div class="ruled">
              <p data-stage="4">{{ program.timeline[3]?.desc }}</p>
            </div>
          </section>
        </div>
      </div>

      <footer class="foot">
        <div class="notes">
          <p><sup>1</sup> {{ program.name }}, Nigeria: {{ affiliation }}.</p>
          <p><sup>2</sup> A postdoctoral researcher or industry scientist.</p>
        </div>
        <div data-stage="4" class="stamp">Submitted</div>
      </footer>
    </div>
  </figure>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | drawing: StepUp manuscript.
   A journal page, not an app card: running head, numbered sections on
   ruled lines that fill in month by month, a real figure, footnotes.
   Every size is in em off one base that tracks the sheet's width, so the
   drawing scales as a unit. Narrow sheets stack one column; wide ones set
   two, which keeps the base readable on a laptop. */
.manuscript {
  container-type: inline-size;
  margin: 0;
  /* Printed on pale lilac cloth with a faint adire weave, so the page
     belongs to the violet scene instead of glaring white. */
  background:
    linear-gradient(rgb(239 232 251 / 0.93), rgb(239 232 251 / 0.93)),
    url('../../../field/adire.svg') 0 0 / 180px 180px,
    #efe8fb;
  color: #1d0f45;
  border-radius: 0.35em;
  box-shadow: 0 24px 60px -28px rgb(10 4 30 / 0.85);
  user-select: none;
}
.sheet {
  font-family: 'IBM Plex Sans', 'IBM Plex Sans Fallback', system-ui, sans-serif;
  font-size: clamp(10.5px, 3cqw, 13.5px);
  line-height: 1.45;
  padding: 1.75em 6.5% 1.85em;
}
p {
  margin: 0;
}
.running {
  display: flex;
  justify-content: space-between;
  padding-bottom: 0.6em;
  border-bottom: 1px solid #0e1217;
  font-size: 0.82em;
  letter-spacing: 0.02em;
  color: #4e3f7a;
}
.title {
  margin-top: 1.4em;
  font-family: 'Madimi One', 'Madimi One Fallback', system-ui, sans-serif;
  font-size: 2.1em;
  line-height: 1.05;
}
.authors {
  margin-top: 0.5em;
  font-size: 1.05em;
  color: #3b2c69;
}
sup {
  font-size: 0.7em;
  color: #6a35e0;
}
.abstract {
  margin-top: 1.4em;
  padding: 0.8em 0 0.9em;
  border-top: 1px solid rgba(14, 18, 23, 0.18);
  border-bottom: 1px solid rgba(14, 18, 23, 0.18);
}
.label {
  font-weight: 600;
  font-size: 0.9em;
}
.abstract p {
  font-style: italic;
}
.head {
  font-weight: 600;
}
.n {
  display: inline-block;
  width: 1.4em;
  color: #6a35e0;
  font-variant-numeric: tabular-nums;
}
/* Empty ruled lines show where each section will be written. */
.ruled {
  margin-top: 0.2em;
  min-height: 3.4em;
  background: repeating-linear-gradient(
    to bottom,
    transparent 0 calc(1.45em - 1px),
    rgba(29, 15, 69, 0.14) calc(1.45em - 1px) 1.45em
  );
  color: #1d0f45;
}
.ticks {
  display: block;
  width: 100%;
  margin-top: 0.35em;
  color: #6a35e0;
}
.note,
.caption {
  font-size: 0.85em;
  color: #4e3f7a;
}
.plot {
  display: block;
  width: 100%;
  overflow: visible;
  color: #1d0f45;
}
.caption {
  margin-top: 0.4em;
}
.cols {
  margin-top: 1.4em;
  display: flex;
  flex-direction: column;
  gap: 1.2em;
}
.col {
  display: contents;
}
.sec-methods {
  order: 1;
}
.sec-figure {
  order: 2;
}
.sec-data {
  order: 3;
}
.sec-results {
  order: 4;
}
.sec-symposium {
  order: 5;
}
.foot {
  margin-top: 1.8em;
  padding-top: 0.7em;
  border-top: 1px solid rgba(14, 18, 23, 0.18);
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5em;
}
.notes {
  font-size: 0.82em;
  color: #4e3f7a;
  max-width: 64%;
}
.stamp {
  flex: none;
  rotate: -7deg;
  padding: 0.25em 0.55em 0.3em;
  border: 2.5px solid #6a35e0;
  color: #6a35e0;
  font-family: 'Madimi One', 'Madimi One Fallback', system-ui, sans-serif;
  font-size: 1.7em;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  mix-blend-mode: multiply;
}
@container (min-width: 26rem) {
  .sheet {
    font-size: max(11px, 1.96cqw);
  }
  .cols {
    display: grid;
    grid-template-columns: 1.15fr 0.85fr;
    column-gap: 2em;
    align-items: start;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 1.2em;
  }
}
</style>
