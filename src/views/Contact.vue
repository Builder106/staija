<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { trackInquirySubmit } from '../services/analytics';

// Contact, in the legend. One real address, with the subject filled in
// for the common reasons people write.
const CONTACT = 'contact@staija.org';
const topics = [
  { label: 'A question about StepUp or Dynamerge', subject: 'Program question' },
  { label: 'A partnership or sponsorship', subject: 'Partnership' },
  { label: 'Something else', subject: 'Hello' },
];
const mailto = (subject: string) => `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`;
</script>

<template>
  <div class="contact">
    <h1 class="field-display">Contact</h1>
    <p class="field-lede">
      Write to <a :href="`mailto:${CONTACT}`">{{ CONTACT }}</a>.
    </p>

    <ul class="field-rows">
      <li v-for="t in topics" :key="t.subject">
        <a
          :href="mailto(t.subject)"
          class="field-row"
          @click="trackInquirySubmit({ type: 'contact' })"
        >
          <span class="field-row-title">{{ t.label }}</span>
          <span class="field-meta">Opens an email with the subject filled in.</span>
        </a>
      </li>
    </ul>

    <p class="field-body">
      Press, see <RouterLink to="/press">Press</RouterLink>. Mentoring or internships, see
      <RouterLink to="/get-involved">Mentors and partners</RouterLink>.
    </p>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | contact */
.contact {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.field-row .field-meta {
  margin: 0;
}
.contact > .field-body {
  margin-top: 1.75rem;
}
</style>
