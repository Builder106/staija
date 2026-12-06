<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiButton from '../../components/ui/UiButton.vue';
import UiCard from '../../components/ui/UiCard.vue';
import { DatabaseService } from '../../services/database';
import {
  AuthService,
  MentorService,
  type MentorAssignment,
  type MentorFeedback,
  type UserProfile,
} from '../../services/firebase';

const route = useRoute();
const router = useRouter();

const studentId = computed(() => String(route.params.studentId ?? ''));

const assignment = ref<MentorAssignment | null>(null);
const studentProfile = ref<UserProfile | null>(null);
const pastFeedback = ref<MentorFeedback[]>([]);
const loading = ref(true);
const error = ref('');
const notAssigned = ref(false);

const draft = ref('');
const submitting = ref(false);
const submitError = ref('');

const studentName = computed(() => {
  return studentProfile.value?.displayName || studentProfile.value?.email || 'Student';
});

const programLabel = computed(() => {
  if (!assignment.value) return '';
  return assignment.value.program === 'stepup_scholars' ? 'StepUp Scholars' : 'Dynamerge';
});

async function loadData() {
  loading.value = true;
  error.value = '';
  notAssigned.value = false;
  try {
    const currentUser = AuthService.getCurrentUser();
    if (!currentUser) {
      router.push('/login');
      return;
    }
    if (!studentId.value) {
      error.value = 'Missing student ID.';
      return;
    }

    const [a, profile, fb] = await Promise.all([
      MentorService.getAssignment(currentUser.uid, studentId.value),
      DatabaseService.getUserProfile(studentId.value),
      MentorService.getFeedbackForStudent(currentUser.uid, studentId.value),
    ]);

    if (!a) {
      // The mentor isn't assigned to this student. Don't reveal whether the
      // student exists — just say there's no active pairing.
      notAssigned.value = true;
      return;
    }

    assignment.value = a;
    studentProfile.value = profile;
    pastFeedback.value = fb;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load this student.';
  } finally {
    loading.value = false;
  }
}

async function handleSubmit() {
  if (submitting.value) return;
  const content = draft.value.trim();
  if (!content) {
    submitError.value = 'Please write some feedback before submitting.';
    return;
  }
  if (!assignment.value) {
    submitError.value = 'You can only submit feedback for an actively assigned student.';
    return;
  }

  submitting.value = true;
  submitError.value = '';
  try {
    const currentUser = AuthService.getCurrentUser();
    if (!currentUser) throw new Error('Not signed in.');
    const id = await MentorService.submitFeedback({
      mentorId: currentUser.uid,
      studentId: studentId.value,
      content,
    });
    pastFeedback.value = [
      {
        id,
        mentorId: currentUser.uid,
        studentId: studentId.value,
        content,
        submittedAt: new Date(),
      },
      ...pastFeedback.value,
    ];
    draft.value = '';
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : 'Failed to submit feedback.';
  } finally {
    submitting.value = false;
  }
}

type TimestampLike =
  | Date
  | { toDate: () => Date }
  | { seconds: number; nanoseconds?: number }
  | string
  | number
  | null
  | undefined;

function timeAgo(value: TimestampLike): string {
  const ms = Date.now() - toMillis(value);
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} day${day === 1 ? '' : 's'} ago`;
  return new Date(toMillis(value)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function toMillis(value: TimestampLike): number {
  if (value instanceof Date) return value.getTime();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().getTime();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return new Date(value).getTime();
  }
  return 0;
}

onMounted(loadData);
watch(studentId, loadData);
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          to="/mentor"
          class="inline-flex items-center gap-1.5 text-sm text-ink/60 hover:text-ink mb-4 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" />
          Back to your students
        </RouterLink>

        <h1
          v-if="loading"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Loading feedback…
        </h1>
        <h1
          v-else-if="notAssigned || error"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Mentor feedback
        </h1>
        <template v-else>
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            {{ studentName }}
          </h1>
          <p class="font-mono text-xs text-ink/60">
            Mentor feedback<template v-if="programLabel"> | {{ programLabel }}</template
            ><template v-if="studentProfile?.email"> | {{ studentProfile.email }}</template>
          </p>
        </template>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-3xl flex flex-col gap-8">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="notAssigned" class="p-6 md:p-8 bg-surface">
          <h2 class="font-display text-lg font-semibold text-ink mb-2">Not your student</h2>
          <Body class="text-ink/75 text-sm">
            You don't have an active mentor assignment for this student, so this feedback page isn't
            available to you. If you think this is a mistake, email
            <a
              href="mailto:contact@staija.org"
              class="text-brand-violet hover:underline focus-ring-brand"
            >
              contact@staija.org </a
            >.
          </Body>
        </UiCard>

        <UiCard
          v-else-if="error"
          class="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 dark:border-rose-800/50 dark:bg-rose-950/35 p-6"
          role="alert"
        >
          <div class="flex items-center gap-3 text-rose-700 dark:text-rose-300">
            <Icon icon="lucide:alert-circle" width="20" class="shrink-0" />
            <span class="font-semibold">Couldn't load this page.</span>
          </div>
          <p class="text-sm text-ink/75 m-0">{{ error }}</p>
        </UiCard>

        <template v-else>
          <!-- New feedback form -->
          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-2">Leave feedback</h2>
            <Body class="text-ink/65 mb-5 text-sm">
              Visible to you and to STAIJA staff. Don't include anything you wouldn't want the
              student to read eventually, as they may see this in a future student view.
            </Body>
            <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
              <textarea
                v-model="draft"
                rows="6"
                :disabled="submitting"
                placeholder="What's going well? What needs attention? Any concerns to flag?"
                class="w-full rounded-xl border hairline-ink bg-paper px-4 py-3 text-base leading-relaxed font-sans text-ink placeholder:text-ink/45 focus:border-brand-violet focus-ring-brand disabled:opacity-60"
              />
              <p
                v-if="submitError"
                role="alert"
                class="text-sm text-rose-700 dark:text-rose-300 m-0"
              >
                {{ submitError }}
              </p>
              <div class="flex items-center justify-between gap-4">
                <span class="font-mono text-xs text-ink/55 tabular-nums">
                  {{ draft.trim().length }} character{{ draft.trim().length === 1 ? '' : 's' }}
                </span>
                <UiButton variant="primary" type="submit" :disabled="submitting || !draft.trim()">
                  <Icon
                    v-if="submitting"
                    icon="lucide:loader-2"
                    width="16"
                    class="animate-spin mr-1.5"
                  />
                  {{ submitting ? 'Submitting…' : 'Submit feedback' }}
                </UiButton>
              </div>
            </form>
          </UiCard>

          <!-- Past feedback -->
          <div>
            <h2 class="font-display text-lg font-semibold text-ink mb-4">Your past feedback</h2>
            <div v-if="pastFeedback.length === 0" class="text-sm text-ink/60">
              You haven't left any feedback for this student yet.
            </div>
            <div v-else class="flex flex-col gap-4">
              <UiCard
                v-for="entry in pastFeedback"
                :key="entry.id ?? entry.content"
                class="p-5 bg-surface"
              >
                <p class="font-mono text-xs text-ink/55 tabular-nums mb-2">
                  {{ timeAgo(entry.submittedAt) }}
                </p>
                <p class="text-base text-ink leading-relaxed whitespace-pre-wrap m-0">
                  {{ entry.content }}
                </p>
              </UiCard>
            </div>
          </div>
        </template>
      </Container>
    </Section>
  </div>
</template>
