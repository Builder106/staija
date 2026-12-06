<script setup lang="ts">
/**
 * Tagged newsletter signup for /stay-connected.
 *
 * Same Mailgun-mailing-list endpoint as the footer form, plus an
 * `interestTag` so future drip campaigns can segment by audience
 * (next-cycle applicant vs. mentor-curious vs. general). Shows an
 * unavailable state when `VITE_NEWSLETTER_ENDPOINT` is unset so
 * unconfigured environments do not claim a signup succeeded.
 *
 * The default interest tag respects the `?from` / `reason` the page
 * was opened with, so a visitor who arrived because StepUp is closed
 * sees "StepUp — next cycle" preselected.
 */
import { defineProps, ref, watch } from 'vue';
import { trackNewsletterSignup } from '../../services/analytics';
import { getCapturedReferrerId } from '../../services/referrals';
import { getAppConfig } from '../../utils/env';

const props = defineProps<{
  /** Program slug the visitor was looking at, when known. Used to
   *  preselect the matching interest tag. */
  from: string;
  /** Why the visitor landed here ('closed', 'eligibility', etc.).
   *  Forwarded to the endpoint as part of `source` so analytics can
   *  attribute drip-campaign performance back to the original gap. */
  reason: string;
}>();

type InterestTag = 'stepup-next' | 'dynamerge-next' | 'mentor' | 'general';
const OPTIONS: { value: InterestTag; label: string }[] = [
  { value: 'stepup-next', label: 'StepUp Scholars, next cycle' },
  { value: 'dynamerge-next', label: 'Dynamerge, next cycle' },
  { value: 'mentor', label: 'Becoming a mentor' },
  { value: 'general', label: 'Just general STAIJA updates' },
];

function defaultTag(from: string): InterestTag {
  if (from === 'stepup-scholars' || from === 'stepup') return 'stepup-next';
  if (from === 'dynamerge') return 'dynamerge-next';
  return 'general';
}

const email = ref('');
const interestTag = ref<InterestTag>(defaultTag(props.from));
const honeypot = ref('');
const status = ref<'idle' | 'submitting' | 'success' | 'error'>('idle');
const error = ref<string | null>(null);

watch(
  () => props.from,
  (next) => {
    // Only override when the user hasn't touched the dropdown yet
    // (i.e. status is still idle and the current value matches what a
    // prior `from` would've defaulted to).
    if (status.value !== 'idle') return;
    interestTag.value = defaultTag(next);
  },
);

async function handleSubmit(e: Event) {
  e.preventDefault();
  if (status.value === 'submitting') return;
  if (honeypot.value) return; // silent drop

  status.value = 'submitting';
  error.value = null;

  const endpoint = getAppConfig().newsletterEndpoint;
  const source = `stay-connected:${props.reason || 'direct'}`;
  // Pull the referrer attribution captured on page load. `null` when
  // this visitor arrived without a `?ref=` in the URL — fine, the
  // server treats absent as "no referrer."
  const referrerId = getCapturedReferrerId();

  if (!endpoint) {
    status.value = 'error';
    error.value = 'Newsletter sign-ups are temporarily unavailable. Please try again later.';
    return;
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.value,
        source,
        interestTag: interestTag.value,
        ...(props.from ? { program: props.from } : {}),
        ...(referrerId ? { referrerId } : {}),
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? 'Subscription failed');
    }
    trackNewsletterSignup(`${source}:${interestTag.value}`);
    status.value = 'success';
    email.value = '';
  } catch (err) {
    status.value = 'error';
    error.value = err instanceof Error ? err.message : 'Subscription failed';
  }
}
</script>

<template>
  <section class="notify" aria-labelledby="notify-title">
    <h2 id="notify-title" class="field-title">Tell us what to send</h2>
    <p class="field-body">
      One short email when the cycle you care about opens. Nothing weekly, nothing else.
    </p>

    <form v-if="status !== 'success'" class="field-form" @submit="handleSubmit">
      <label class="field-label" for="notify-me-interest">
        I'm interested in
        <select id="notify-me-interest" v-model="interestTag" class="field-input">
          <option v-for="o in OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
      <label class="field-label" for="notify-me-email">
        Email
        <input
          id="notify-me-email"
          v-model="email"
          class="field-input"
          type="email"
          required
          autocomplete="email"
          :disabled="status === 'submitting'"
        />
      </label>
      <input
        v-model="honeypot"
        type="text"
        name="trap"
        tabindex="-1"
        autocomplete="off"
        aria-hidden="true"
        class="trap"
      />
      <p v-if="error" role="alert" class="field-error">{{ error }}</p>
      <p class="notify-act">
        <button type="submit" class="field-action" :disabled="status === 'submitting'">
          {{ status === 'submitting' ? 'Adding you' : 'Notify me' }}
        </button>
      </p>
    </form>

    <div v-else class="done" role="status">
      <p class="done-title">You're on the list.</p>
      <p class="field-meta">Check your inbox to confirm. We won't email you again until you do.</p>
    </div>
  </section>
</template>

<style scoped>
.notify-act {
  margin: 0.25rem 0 0;
}
.done {
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--f-line);
  max-width: 30rem;
}
.done-title {
  font-family: var(--f-display);
  font-size: 1.5rem;
  color: var(--f-stepup-text);
}
</style>
