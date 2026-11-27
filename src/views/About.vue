<script setup lang="ts">
import { RouterLink } from 'vue-router';

// About sits on the field with the research halos on: the founding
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
    </section>

    <section class="field-part">
      <h2 class="field-title">Why the map</h2>
      <p class="field-body">
        Talent is evenly distributed across the continent. Opportunity, equipment, and mentorship
        are not. The map beside this page draws both: a dot for every million people, and an amber
        halo for each country's researchers per million, from UNESCO's latest figures. The
        <RouterLink to="/index">Index</RouterLink> lists every country's numbers and years.
      </p>
    </section>
  </article>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | About */
.about {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
</style>
