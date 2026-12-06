<script setup lang="ts">
/**
 * "Refer someone who fits" share card.
 *
 * One copyable link + a small row of share targets (WhatsApp, Email,
 * Threads). The `?ref=stay-connected` tag on the outbound URL lets
 * downstream signups attribute themselves to this surface — measured
 * via the existing newsletter `source` field when a referred visitor
 * subscribes here, not via per-share UUIDs (v1 keeps it simple).
 *
 * Prefilled share text references the program the *current* visitor
 * was looking at, since they're the best judge of who in their
 * network it suits.
 */
import { computed, defineProps, onUnmounted, ref } from 'vue';
import { useAuth } from '../../composables/useAuth';
import { getOrMintMyReferralId } from '../../services/referrals';

const props = defineProps<{
  from: string;
}>();

const { user } = useAuth();

// Stable referral ID for this visitor. For signed-in users it's
// `u-<uid>` (so a future leaderboard can credit them by name). For
// anonymous visitors it's `a-<short-random>`, persisted in
// localStorage so a follow-up visit keeps the same identity.
const myRefId = computed(() => getOrMintMyReferralId(user.value?.uid ?? null));

const PROGRAM_LABELS: Record<string, string> = {
  'stepup-scholars': 'StepUp Scholars',
  stepup: 'StepUp Scholars',
  dynamerge: 'Dynamerge',
};

// Build the share URL from the current origin so the link works in
// preview deployments and local dev without hardcoding staija.org.
// `?ref=<myRefId>` is the per-user attribution marker — distinct per
// sharer so a future leaderboard can credit signups back to them.
const shareUrl = computed(() => {
  const ref = myRefId.value || 'stay-connected';
  const origin = typeof window === 'undefined' ? 'https://staija.org' : window.location.origin;
  if (props.from === 'stepup-scholars' || props.from === 'stepup') {
    return `${origin}/programs/stepup-scholars?ref=${ref}`;
  }
  if (props.from === 'dynamerge') {
    return `${origin}/programs/dynamerge?ref=${ref}`;
  }
  return `${origin}/?ref=${ref}`;
});

const shareMessage = computed(() => {
  const label = PROGRAM_LABELS[props.from];
  if (label) {
    return `STAIJA runs ${label}, a STEM research program for African high-school and gap-year students. Worth a look:`;
  }
  return `STAIJA runs STEM research programs for African high-school and gap-year students. Worth a look:`;
});

const fullShareText = computed(() => `${shareMessage.value} ${shareUrl.value}`);

const whatsappHref = computed(
  () => `https://wa.me/?text=${encodeURIComponent(fullShareText.value)}`,
);
const emailHref = computed(() => {
  const subject = encodeURIComponent('Thought of you: STAIJA');
  const body = encodeURIComponent(`${shareMessage.value}\n\n${shareUrl.value}`);
  return `mailto:?subject=${subject}&body=${body}`;
});
const threadsHref = computed(
  () => `https://threads.net/intent/post?text=${encodeURIComponent(fullShareText.value)}`,
);

type CopyFeedback = 'idle' | 'copied' | 'error';

const copyFeedback = ref<CopyFeedback>('idle');
let copyFeedbackTimer: ReturnType<typeof setTimeout> | undefined;

function clearCopyFeedbackTimer() {
  if (copyFeedbackTimer === undefined) return;
  clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = undefined;
}

function setCopyFeedback(feedback: CopyFeedback) {
  clearCopyFeedbackTimer();
  copyFeedback.value = feedback;
  if (feedback === 'idle') return;

  copyFeedbackTimer = setTimeout(
    () => {
      copyFeedback.value = 'idle';
      copyFeedbackTimer = undefined;
    },
    feedback === 'error' ? 5000 : 2000,
  );
}

async function copyLink() {
  setCopyFeedback('idle');
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      throw new Error('Clipboard API unavailable');
    }
    await navigator.clipboard.writeText(shareUrl.value);
    setCopyFeedback('copied');
  } catch {
    setCopyFeedback('error');
  }
}

onUnmounted(clearCopyFeedbackTimer);
</script>

<template>
  <section class="refer" aria-labelledby="refer-title">
    <h2 id="refer-title" class="field-title">Know someone who fits?</h2>
    <p class="field-body">
      Send the link to a cousin, a classmate, or whoever you thought of while reading this.
    </p>
    <div class="link-row">
      <input
        :value="shareUrl"
        readonly
        aria-label="Share link"
        class="field-input"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button
        type="button"
        class="field-action is-quiet"
        :aria-describedby="copyFeedback === 'error' ? 'share-link-copy-feedback' : undefined"
        @click="copyLink"
      >
        {{ copyFeedback === 'copied' ? 'Copied' : 'Copy link' }}
      </button>
    </div>
    <p
      v-if="copyFeedback === 'error'"
      id="share-link-copy-feedback"
      class="field-meta"
      role="status"
      aria-live="polite"
    >
      Automatic copying is blocked in this browser. Select the link above to copy it manually.
    </p>
    <p class="share">
      <a :href="whatsappHref" class="thread-link" target="_blank" rel="noopener">WhatsApp</a>
      <a :href="emailHref" class="thread-link">Email</a>
      <a :href="threadsHref" class="thread-link" target="_blank" rel="noopener">Threads</a>
    </p>
  </section>
</template>

<style scoped>
.link-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem 1.25rem;
  margin-top: 1.25rem;
  max-width: 30rem;
}
.link-row .field-input {
  flex: 1 1 15rem;
  font-size: 0.9375rem;
  color: var(--f-muted);
}
.share {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1.5rem;
  margin: 1.25rem 0 0;
}
</style>
