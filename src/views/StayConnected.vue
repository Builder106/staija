<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import NotifyMeForm from '../components/stay-connected/NotifyMeForm.vue';
import ReferAFriend from '../components/stay-connected/ReferAFriend.vue';
import { resolveReferrerDisplayName } from '../services/referrals';

// Stay connected: where a visitor lands when a program is closed or not
// the right fit yet. It keeps the visitor's dot lit if they found it.
const route = useRoute();
const from = computed(() => (typeof route.query.from === 'string' ? route.query.from : ''));
const reason = computed(() => (typeof route.query.reason === 'string' ? route.query.reason : ''));
const referrerId = computed(() => (typeof route.query.ref === 'string' ? route.query.ref : null));

const referrerName = ref<string | null>(null);
watch(
  referrerId,
  async (id) => {
    referrerName.value = null;
    if (!id) return;
    const name = await resolveReferrerDisplayName(id);
    if (referrerId.value === id) referrerName.value = name;
  },
  { immediate: true },
);

const LABELS: Record<string, string> = {
  'stepup-scholars': 'StepUp Scholars',
  stepup: 'StepUp Scholars',
  dynamerge: 'Dynamerge',
};
const program = computed(() => LABELS[from.value] ?? '');

const headline = computed(() => {
  if (referrerName.value) return `${referrerName.value} sent you here.`;
  if (reason.value === 'upcoming' && program.value) return `${program.value} opens soon.`;
  if (reason.value === 'closed' && program.value) return `${program.value} isn't open right now.`;
  if (reason.value === 'eligibility' && program.value)
    return `${program.value} isn't the right fit yet.`;
  return 'Stay close to the next cycle.';
});
const dek = computed(() => {
  if (reason.value === 'eligibility') {
    return 'Maybe you are a year too young, or in a country this program does not cover yet. Find your dot to see what does take you.';
  }
  return 'Applications open on a cycle. Leave your email and we will tell you the day the next one opens.';
});
</script>

<template>
  <div class="stay">
    <h1 class="field-display">{{ headline }}</h1>
    <p class="field-lede">{{ dek }}</p>
    <p class="field-body">
      <RouterLink to="/find" class="thread-link">Find your dot</RouterLink> to check which program
      takes you.
    </p>

    <div class="field-part">
      <NotifyMeForm :from="from" :reason="reason" />
    </div>
    <div class="field-part">
      <ReferAFriend :from="from" />
    </div>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | stay connected */
.stay {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
</style>
