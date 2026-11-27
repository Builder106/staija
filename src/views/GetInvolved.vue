<script setup lang="ts">
import { trackInquirySubmit } from '../services/analytics';

// The margin of the field: the mentors and partners whose threads reach
// students where they live. There is no form here, because nothing would
// receive it; each path opens an email with the subject filled in.
const CONTACT = 'contact@staija.org';

const paths = [
  {
    id: 'mentor',
    inquiry: 'volunteer',
    title: 'Mentor a scholar',
    desc: 'We are looking for scientists, researchers, and tech professionals to mentor our scholars. Share your expertise, review research proposals, or lead a virtual workshop.',
    who: [
      'Currently in a STEM profession or postgraduate study',
      'Passionate about youth development',
      'Can commit 2 to 4 hours per month',
    ],
    include: 'your name, your field, a LinkedIn or university profile, and why you want to mentor',
    subject: 'Mentoring',
  },
  {
    id: 'partner',
    inquiry: 'partner',
    title: 'Partner with STAIJA',
    desc: 'Universities, research institutes, and companies can partner with STAIJA to fund cohorts, provide lab space, or offer internships to our alumni.',
    who: [
      'Registered organization or academic institution',
      'Aligned with our mission to widen access to STEM',
      'Able to offer resources or funding',
    ],
    include: 'your organization, a contact person, and how you would like to work together',
    subject: 'Partnership',
  },
  {
    id: 'intern',
    inquiry: 'intern',
    title: 'Intern with the team',
    desc: 'Join our core team for a three-month remote internship. Help with communications, program operations, or data analysis.',
    who: [
      'Current undergraduate or recent graduate',
      'Strong communication and organizational skills',
      'Can commit 10 to 15 hours per week',
    ],
    include:
      'your university, the role you want (operations, communications or data), and a short note about yourself',
    subject: 'Internship',
  },
] as const;

function mailto(subject: string) {
  return `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`;
}
</script>

<template>
  <div class="involved">
    <h1 class="field-display">Mentors and partners</h1>
    <p class="field-lede">
      Every thread on the map starts here, at the margin: someone with time, knowledge or resources
      reaching a student where they live.
    </p>

    <section v-for="p in paths" :id="p.id" :key="p.id" class="field-part">
      <h2 class="field-title">{{ p.title }}</h2>
      <p class="field-body">{{ p.desc }}</p>
      <ul class="who">
        <li v-for="w in p.who" :key="w">{{ w }}</li>
      </ul>
      <p class="field-body">In your email, include {{ p.include }}.</p>
      <p class="act">
        <a
          :href="mailto(p.subject)"
          class="field-action"
          @click="trackInquirySubmit({ type: p.inquiry })"
        >
          Email us about {{ p.subject.toLowerCase() }}
        </a>
      </p>
      <p class="field-meta">{{ CONTACT }}</p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | the margin: mentors and partners */
.involved {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.who {
  margin: 1rem 0 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 0.35rem;
  max-width: 34rem;
}
.act {
  margin: 1.5rem 0 0;
}
</style>
