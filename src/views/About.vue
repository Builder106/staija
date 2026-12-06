<script setup lang="ts">
import { RouterLink } from 'vue-router';

// About sits on the globe with the research stalks up: the founding
// sentence, measured. The copy is STAIJA's own story, kept to facts the
// organization has stated.
</script>

<template>
  <article class="about">
    <h1 class="field-display">Started by students, a few years ahead.</h1>
    <p class="field-lede">
      STAIJA was started in 2023 by students about to enter college who wanted to prepare high
      school students for their own college journeys. What began as a weekend seminar for 15
      high-schoolers now runs programs across Africa.
    </p>

    <section class="field-part">
      <h2 class="field-title">Doing science, not hearing about it</h2>
      <p class="field-body">
        We learned early that teaching students about science wasn't enough; they needed to
        <em>do</em> science. That meant a real question, clean data sets, and mentors who treated
        them as future colleagues.
      </p>
      <p class="field-body">
        None of that needs a lab. Our scholars work from their own laptops, wherever they live, and
        the mentors come to them.
      </p>
    </section>

    <section class="field-part">
      <h2 class="field-title">Today</h2>
      <p class="field-body">
        STAIJA runs two programs,
        <RouterLink to="/programs/stepup-scholars">StepUp Scholars</RouterLink> in Nigeria and
        <RouterLink to="/programs/dynamerge">Dynamerge</RouterLink> across Africa, and hosts
        <RouterLink to="/events">STAIJA Talks</RouterLink> for the wider community. Around 100
        students have come through our programs over the last three years, and roughly 200 more have
        joined us at Talks.
      </p>

      <ol class="milestones" aria-label="Growth since 2023">
        <li>
          <span class="milestone-year field-num">2023</span>
          <span class="milestone-text">Weekend college seminar for 15 high school students</span>
        </li>
        <li>
          <span class="milestone-year">Programs</span>
          <span class="milestone-text">Around 100 scholars across StepUp and Dynamerge</span>
        </li>
        <li>
          <span class="milestone-year">Talks</span>
          <span class="milestone-text">Roughly 200 students and guests at open sessions</span>
        </li>
      </ol>
    </section>
  </article>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | About */
.about {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.milestones {
  position: relative;
  list-style: none;
  margin: 2.25rem 0 0;
  padding: 0 0 0 1.4rem;
  display: grid;
  gap: 1.25rem;
  max-width: 30rem;
}
.milestones::before {
  content: '';
  position: absolute;
  left: 0.32rem;
  top: 0.45rem;
  bottom: 0.45rem;
  width: 2px;
  background: linear-gradient(
    var(--f-stepup),
    color-mix(in oklab, var(--f-stepup) 30%, transparent)
  );
}
.milestones li {
  position: relative;
  display: grid;
  gap: 0.15rem;
}
.milestones li::before {
  content: '';
  position: absolute;
  left: -1.4rem;
  top: 0.42rem;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 50%;
  border: 2px solid var(--f-stepup);
  background: var(--f-ground);
}
.milestone-year {
  font-family: var(--f-display);
  font-size: 1.15rem;
  color: var(--f-stepup-text);
}
.milestone-text {
  color: var(--f-muted);
}
</style>
