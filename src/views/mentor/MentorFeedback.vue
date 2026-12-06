<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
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
  <article class="fb-desk">
    <header class="fb-head">
      <RouterLink to="/mentor" class="lms-back">
        <Icon icon="lucide:arrow-left" width="15" />
        Back to your students
      </RouterLink>

      <h1 v-if="loading" class="lms-display">Loading feedback…</h1>
      <h1 v-else-if="notAssigned || error" class="lms-display">Mentor feedback</h1>
      <template v-else>
        <h1 class="lms-display">{{ studentName }}</h1>
        <p class="lms-meta fb-meta">
          Mentor feedback<template v-if="programLabel"> | {{ programLabel }}</template
          ><template v-if="studentProfile?.email"> | {{ studentProfile.email }}</template>
        </p>
      </template>
    </header>

    <div v-if="loading" class="fb-state" role="status">
      <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
      <span class="lms-meta">Loading…</span>
    </div>

    <section v-else-if="notAssigned" class="lms-panel">
      <h2 class="lms-title">Not your student</h2>
      <p class="lms-prose fb-note">
        You don't have an active mentor assignment for this student, so this feedback page isn't
        available to you. If you think this is a mistake, email
        <a href="mailto:contact@staija.org" class="lms-thread">contact@staija.org</a>.
      </p>
    </section>

    <div v-else-if="error" class="fb-state lms-error" role="alert">
      <Icon icon="lucide:alert-circle" width="18" />
      <span>{{ error }}</span>
    </div>

    <template v-else>
      <section class="lms-panel">
        <h2 class="lms-title">Leave feedback</h2>
        <p class="lms-prose fb-note">
          Visible to you and to STAIJA staff. Don't include anything you wouldn't want the student
          to read eventually, as they may see this in a future student view.
        </p>
        <form class="fb-form" @submit.prevent="handleSubmit">
          <textarea
            v-model="draft"
            rows="6"
            :disabled="submitting"
            placeholder="What's going well? What needs attention? Any concerns to flag?"
            class="lms-input"
          />
          <p v-if="submitError" role="alert" class="lms-error">{{ submitError }}</p>
          <div class="fb-actions">
            <span class="lms-meta">
              {{ draft.trim().length }} character{{ draft.trim().length === 1 ? '' : 's' }}
            </span>
            <button type="submit" class="lms-action" :disabled="submitting || !draft.trim()">
              {{ submitting ? 'Submitting…' : 'Submit feedback' }}
            </button>
          </div>
        </form>
      </section>

      <section class="lms-panel">
        <h2 class="lms-title">Your past feedback</h2>
        <p v-if="pastFeedback.length === 0" class="lms-meta fb-note">
          You haven't left any feedback for this student yet.
        </p>
        <ul v-else class="lms-rows">
          <li v-for="entry in pastFeedback" :key="entry.id ?? entry.content" class="fb-entry">
            <p class="lms-meta">{{ timeAgo(entry.submittedAt) }}</p>
            <p class="lms-prose fb-entry-body">{{ entry.content }}</p>
          </li>
        </ul>
      </section>
    </template>
  </article>
</template>

<style scoped>
.fb-desk {
  max-width: 48rem;
  margin: 0 auto;
}
.fb-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}
.fb-meta {
  margin-top: 1rem;
}
.fb-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.fb-note {
  margin-top: 0.85rem;
}
.fb-form {
  display: grid;
  gap: 1.25rem;
  margin-top: 1.5rem;
}
.fb-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.fb-entry {
  padding: 1.25rem 0;
  display: grid;
  gap: 0.5rem;
}
.fb-entry-body {
  white-space: pre-wrap;
}
</style>
