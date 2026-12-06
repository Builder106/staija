<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { trackInquirySubmit } from '../services/analytics';

// The margin of the field: the mentors and partners whose threads reach
// students where they live. Three paths share one view with a hash-synced
// switcher, plus a one-click email copy alongside the mailto link.
const CONTACT = 'contact@staija.org';

const paths = [
  {
    id: 'mentor',
    short: 'Mentor',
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
    short: 'Partner',
    inquiry: 'partner',
    title: 'Partner with STAIJA',
    desc: 'Universities, research institutes, and companies can partner with STAIJA to fund cohorts or offer internships to our alumni.',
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
    short: 'Intern',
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

type PathId = (typeof paths)[number]['id'];
const route = useRoute();
const active = ref<PathId>('mentor');
watch(
  () => route.hash,
  (hash) => {
    const clean = hash.replace('#', '') as PathId;
    if (paths.some((p) => p.id === clean)) active.value = clean;
  },
  { immediate: true },
);
const current = computed(() => paths.find((p) => p.id === active.value) ?? paths[0]);

const copied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;
async function copyAddress() {
  try {
    await navigator.clipboard.writeText(CONTACT);
    copied.value = true;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied.value = false), 2000);
  } catch {
    // Clipboard unavailable; the address remains visible.
  }
}
onUnmounted(() => {
  if (copyTimer) clearTimeout(copyTimer);
});

function mailto(subject: string) {
  return `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}`;
}
</script>

<template>
  <div class="involved">
    <h1 class="field-display">Mentors and partners</h1>
    <p class="field-lede">Give a student a few hours a month, or help STAIJA reach more of them.</p>

    <div class="thread-tabs" role="tablist" aria-label="Ways to get involved">
      <button
        v-for="p in paths"
        :key="p.id"
        type="button"
        role="tab"
        class="thread-tab"
        :aria-selected="active === p.id"
        @click="active = p.id"
      >
        {{ p.short }}
      </button>
    </div>

    <section :id="current.id" :key="current.id" class="role" role="tabpanel">
      <h2 class="field-title">{{ current.title }}</h2>
      <p class="field-body">{{ current.desc }}</p>
      <ul class="who">
        <li v-for="w in current.who" :key="w">{{ w }}</li>
      </ul>
      <p class="field-body">In your email, include {{ current.include }}.</p>
      <p class="act">
        <a
          :href="mailto(current.subject)"
          class="field-action"
          @click="trackInquirySubmit({ type: current.inquiry })"
        >
          Email us about {{ current.subject.toLowerCase() }}
        </a>
        <button type="button" class="link-button" @click="copyAddress">
          {{ copied ? 'Copied address' : `Copy ${CONTACT}` }}
        </button>
      </p>
    </section>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | the margin: mentors and partners */
.involved {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.role {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--f-line);
}
.who {
  margin: 1rem 0 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 0.35rem;
  max-width: 34rem;
}
.act {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 1.5rem 0 0;
}
</style>
