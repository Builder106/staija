<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import TutorSessionInspector from '../../../components/learn/mentor/TutorSessionInspector.vue';
import Body from '../../../components/ui/Body.vue';
import Container from '../../../components/ui/Container.vue';
import Section from '../../../components/ui/Section.vue';
import UiButton from '../../../components/ui/UiButton.vue';
import UiCard from '../../../components/ui/UiCard.vue';
import { useAuth } from '../../../composables/useAuth';
import {
  EnrollmentService,
  ProgressService,
  SubmissionService,
  listTutorSessions,
  toMillis,
  type TimestampLike,
  type TutorSessionRecord,
} from '../../../services/learn';
import { MentorService, type MentorStudentProfile } from '../../../services/mentor';
import type {
  AssignmentSubmission,
  Enrollment,
  LessonProgress,
  MentorFeedback,
} from '../../../services/types';

const route = useRoute();
const { user } = useAuth();

const loading = ref(true);
const error = ref<string | null>(null);
const student = ref<MentorStudentProfile | null>(null);
const enrollment = ref<Enrollment | null>(null);
const studentEnrollments = ref<Enrollment[]>([]);
const progress = ref<LessonProgress[]>([]);
const submissions = ref<AssignmentSubmission[]>([]);
const feedback = ref<MentorFeedback[]>([]);
const tutorSessions = ref<TutorSessionRecord[]>([]);
const loadingTutorSessions = ref(false);
const inspectingSessionId = ref<string | null>(null);
const showInspector = ref(false);

const completedCount = computed(
  () => progress.value.filter((p) => p.status === 'completed').length,
);

async function load() {
  if (!user.value) return;
  loading.value = true;
  error.value = null;
  try {
    const studentId = route.params.studentId as string;

    const [s, assignment] = await Promise.all([
      MentorService.getStudentProfile(studentId),
      MentorService.getAssignment(user.value.uid, studentId),
    ]);
    student.value = s;
    if (!assignment) {
      error.value = 'You are not assigned to this student.';
      return;
    }

    // Find the matching active enrollment.
    const mentorEnrollments = await EnrollmentService.getForMentor(user.value.uid);
    const matched = mentorEnrollments.filter((e) => e.studentId === studentId);
    studentEnrollments.value = matched;

    const requestedProgram = typeof route.query.program === 'string' ? route.query.program : null;
    const requestedCohort = typeof route.query.cohort === 'string' ? route.query.cohort : null;
    const requestedCourse = typeof route.query.course === 'string' ? route.query.course : null;
    const own =
      matched.find(
        (e) =>
          (requestedProgram && e.program === requestedProgram) ||
          (requestedCohort && e.cohortId === requestedCohort) ||
          (requestedCourse && e.courseSlug === requestedCourse),
      ) ?? matched[0];

    if (own) {
      enrollment.value = own;
      const enrollmentId = own.id ?? `${own.studentId}_${own.cohortId}`;
      const [p, subs, fb, sessions] = await Promise.all([
        ProgressService.getProgressForEnrollment(enrollmentId, 'mentorId', user.value!.uid),
        SubmissionService.getSubmissionsForEnrollmentAndAssignmentAll(
          enrollmentId,
          user.value!.uid,
        ),
        MentorService.getFeedbackForStudent(user.value.uid, studentId),
        listTutorSessions({ studentId, limit: 15 }).catch(() => [] as TutorSessionRecord[]),
      ]);
      progress.value = p;
      submissions.value = subs;
      feedback.value = fb;
      tutorSessions.value = sessions;
    } else {
      progress.value = [];
      submissions.value = [];
      feedback.value = [];
      tutorSessions.value = [];
    }
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load student.';
  } finally {
    loading.value = false;
  }
}

function fmtDate(value: TimestampLike) {
  return new Date(toMillis(value)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const statusClass: Record<string, string> = {
  submitted: 'text-amber-700 dark:text-amber-300',
  returned: 'text-sky-700 dark:text-sky-300',
  graded: 'text-emerald-700 dark:text-emerald-300',
};

// Quick-copy email feedback. The student profile has the address in
// plain text already, but a one-click copy beats select-all-then-cmd-c
// when mentors are queuing outreach in a separate tab.
const emailCopied = ref(false);
async function copyEmail() {
  const email = student.value?.email;
  if (!email) return;
  try {
    await navigator.clipboard.writeText(email);
    emailCopied.value = true;
    setTimeout(() => {
      emailCopied.value = false;
    }, 1500);
  } catch {
    // Clipboard API can fail under strict-permissions browsers.
    // Silently fail — the address is right there in the link above.
  }
}

// Inline feedback composer writes via MentorService.submitFeedback
// and prepends the new entry to the local list on success.
const feedbackDraft = ref('');
const feedbackSubmitting = ref(false);
const feedbackError = ref<string | null>(null);
const feedbackSuccess = ref(false);

async function submitFeedback() {
  const content = feedbackDraft.value.trim();
  if (!content || feedbackSubmitting.value) return;
  if (!user.value || !student.value) return;
  feedbackSubmitting.value = true;
  feedbackError.value = null;
  feedbackSuccess.value = false;
  try {
    const id = await MentorService.submitFeedback({
      mentorId: user.value.uid,
      studentId: student.value.uid,
      content,
    });
    feedback.value = [
      {
        id,
        mentorId: user.value.uid,
        studentId: student.value.uid,
        content,
        submittedAt: new Date(),
      },
      ...feedback.value,
    ];
    feedbackDraft.value = '';
    feedbackSuccess.value = true;
    setTimeout(() => {
      feedbackSuccess.value = false;
    }, 2000);
  } catch (err) {
    feedbackError.value = err instanceof Error ? err.message : 'Could not save feedback.';
  } finally {
    feedbackSubmitting.value = false;
  }
}

function openInspector(sessionId: string) {
  inspectingSessionId.value = sessionId;
  showInspector.value = true;
}

function closeInspector() {
  showInspector.value = false;
  inspectingSessionId.value = null;
}

watch(
  [
    () => route.params.studentId,
    () => route.query.program,
    () => route.query.cohort,
    () => route.query.course,
  ],
  () => void load(),
);

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-4xl">
        <RouterLink
          to="/mentor"
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> All students
        </RouterLink>
        <template v-if="student">
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            {{ student.displayName || 'No name' }}
          </h1>
          <p class="font-mono text-xs text-ink/60 tabular-nums">
            Student<template v-if="student.email"> | {{ student.email }}</template> |
            {{ completedCount }} lesson{{ completedCount === 1 ? '' : 's' }} completed
          </p>
        </template>
        <h1
          v-else-if="loading"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Loading student…
        </h1>
        <h1
          v-else
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Student unavailable
        </h1>

        <!-- Course switcher if multiple enrollments exist under this mentor -->
        <nav
          v-if="studentEnrollments.length > 1"
          aria-label="Student enrollments"
          class="flex flex-wrap items-center gap-2 mt-5"
        >
          <RouterLink
            v-for="e in studentEnrollments"
            :key="e.id"
            :to="{
              name: 'learn-mentor-student',
              params: { studentId: e.studentId },
              query: { program: e.program },
            }"
            :aria-current="enrollment?.id === e.id ? 'page' : undefined"
            class="px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors focus-ring-brand"
            :class="
              enrollment?.id === e.id
                ? 'border-brand-violet bg-brand-violet/10 text-brand-violet'
                : 'hairline-ink bg-surface text-ink/75 hover:border-brand-violet hover:text-ink'
            "
          >
            {{ e.program === 'stepup_scholars' ? 'StepUp Scholars' : 'Dynamerge' }}
          </RouterLink>
        </nav>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-4xl flex flex-col gap-8">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="student && enrollment">
          <!-- Quick actions: email, schedule a session for this
               cohort. Previously the mentor had to jump back to the
               dashboard and hunt for a "schedule session" link
               unrelated to the student they were already viewing —
               surfacing it inline keeps the mentor in flow. -->
          <UiCard class="p-5 bg-surface flex flex-col sm:flex-row sm:items-center gap-3">
            <a
              v-if="student.email"
              :href="`mailto:${student.email}`"
              class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-brand-violet/10 text-brand-violet hover:bg-brand-violet/15 focus-ring-brand transition-colors"
            >
              <Icon icon="lucide:mail" width="14" />
              Email {{ student.displayName?.split(' ')[0] || 'student' }}
            </a>
            <button
              v-if="student.email"
              type="button"
              class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors focus-ring-brand"
              :class="
                emailCopied
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50'
                  : 'hairline-ink text-ink/80 hover:bg-ink/5'
              "
              @click="copyEmail"
            >
              <Icon :icon="emailCopied ? 'lucide:check' : 'lucide:clipboard'" width="14" />
              {{ emailCopied ? 'Copied' : 'Copy email' }}
            </button>
            <RouterLink
              to="/learn/mentor/schedule"
              class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border hairline-ink text-ink/80 hover:bg-ink/5 focus-ring-brand transition-colors"
            >
              <Icon icon="lucide:calendar-plus" width="14" />
              Schedule a session
            </RouterLink>
          </UiCard>

          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-2">Progress</h2>
            <p class="font-mono text-sm text-ink/80 tabular-nums">
              {{ completedCount }} lesson{{ completedCount === 1 ? '' : 's' }} completed
            </p>
          </UiCard>

          <div>
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Submissions</h2>
            <UiCard v-if="submissions.length === 0" class="p-6 bg-surface">
              <Body class="text-ink/60 text-sm">No submissions yet.</Body>
            </UiCard>
            <UiCard v-else class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li v-for="sub in submissions" :key="sub.id">
                  <RouterLink
                    :to="{ name: 'learn-mentor-submission', params: { id: sub.id } }"
                    class="flex items-center gap-3 px-5 py-4 hover:bg-ink/[0.03] transition-colors focus-ring-brand"
                  >
                    <Icon icon="lucide:file-edit" width="18" class="text-ink/50 shrink-0" />
                    <div class="flex-1 min-w-0">
                      <div class="text-sm font-medium text-ink truncate capitalize">
                        {{ sub.assignmentSlug.replace(/-/g, ' ') }}
                      </div>
                      <div class="font-mono text-xs text-ink/60 tabular-nums mt-0.5">
                        {{ fmtDate(sub.submittedAt) }}
                      </div>
                    </div>
                    <span
                      class="font-mono text-xs font-semibold capitalize shrink-0"
                      :class="statusClass[sub.status]"
                    >
                      {{ sub.status }}
                    </span>
                    <Icon icon="lucide:chevron-right" width="14" class="text-ink/35 shrink-0" />
                  </RouterLink>
                </li>
              </ul>
            </UiCard>
          </div>

          <!-- AI STEM Tutor Activity & Whiteboard -->
          <div>
            <div class="flex items-baseline justify-between mb-3 gap-4">
              <h2 class="font-display text-lg font-semibold text-ink">
                AI STEM Tutor &amp; Whiteboard
              </h2>
              <span
                v-if="tutorSessions.length > 0"
                class="font-mono text-xs text-ink/60 tabular-nums"
              >
                {{ tutorSessions.length }} session{{ tutorSessions.length === 1 ? '' : 's' }}
              </span>
            </div>

            <UiCard v-if="loadingTutorSessions" class="p-6 bg-surface text-center" role="status">
              <Icon
                icon="lucide:loader-2"
                width="20"
                class="animate-spin text-brand-violet mx-auto"
              />
            </UiCard>

            <UiCard v-else-if="tutorSessions.length === 0" class="p-6 bg-surface">
              <Body class="text-ink/60 text-sm">
                No AI tutor sessions recorded yet for this student.
              </Body>
            </UiCard>

            <UiCard v-else class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li v-for="s in tutorSessions" :key="s.id">
                  <button
                    type="button"
                    class="w-full text-left flex items-center justify-between gap-4 px-5 py-4 hover:bg-ink/[0.03] transition-colors focus-ring-brand"
                    @click="openInspector(s.id)"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <Icon icon="lucide:sparkles" width="18" class="text-brand-violet shrink-0" />
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium text-ink truncate">
                          {{ s.lessonTitle || 'General Lesson Tutor' }}
                        </div>
                        <div class="font-mono text-xs text-ink/60 tabular-nums mt-0.5 capitalize">
                          {{ fmtDate(s.updatedAt || s.createdAt) }} | {{ s.mode }} |
                          {{ s.messageCount }} messages
                        </div>
                      </div>
                    </div>

                    <span
                      class="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-violet shrink-0"
                    >
                      <span>Inspect</span>
                      <Icon icon="lucide:arrow-right" width="12" />
                    </span>
                  </button>
                </li>
              </ul>
            </UiCard>
          </div>

          <div>
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Feedback you've left</h2>

            <!-- Inline composer. Replaces a "+ Leave new feedback"
                 link that used to navigate away to a dedicated page
                 and made the mentor lose all the student context
                 they were just reading. The submit handler writes
                 via MentorService.submitFeedback (same path the
                 standalone page uses) and prepends the new row to
                 the local list on success — no reload. -->
            <UiCard class="p-5 md:p-6 bg-surface mb-4">
              <form class="flex flex-col gap-3" @submit.prevent="submitFeedback">
                <label for="mentor-feedback-draft" class="text-sm font-medium text-ink">
                  Add a note for {{ student.displayName?.split(' ')[0] || 'this student' }}
                </label>
                <textarea
                  id="mentor-feedback-draft"
                  v-model="feedbackDraft"
                  name="feedback"
                  rows="3"
                  placeholder="Leave a note for the student — what's going well, what to focus on next…"
                  class="border hairline-ink rounded-xl px-4 py-3 text-sm bg-paper text-ink focus:border-brand-violet focus-ring-brand resize-y"
                />
                <div class="flex flex-wrap items-center gap-3">
                  <UiButton
                    type="submit"
                    variant="primary"
                    :disabled="!feedbackDraft.trim() || feedbackSubmitting"
                  >
                    <span v-if="feedbackSubmitting" class="flex items-center gap-2">
                      <Icon icon="lucide:loader-2" width="14" class="animate-spin" />
                      Sending…
                    </span>
                    <span v-else class="flex items-center gap-2">
                      <Icon icon="lucide:send-horizontal" width="14" />
                      Send feedback
                    </span>
                  </UiButton>
                  <p
                    v-if="feedbackError"
                    class="text-xs text-rose-700 dark:text-rose-300 m-0"
                    role="alert"
                  >
                    {{ feedbackError }}
                  </p>
                  <p
                    v-else-if="feedbackSuccess"
                    class="text-xs text-emerald-700 dark:text-emerald-300 m-0"
                    role="status"
                  >
                    <Icon icon="lucide:check" width="12" class="inline -mt-0.5" /> Saved.
                  </p>
                  <p v-else class="text-xs text-ink/55 m-0">
                    The student sees this on their dashboard.
                  </p>
                </div>
              </form>
            </UiCard>

            <UiCard v-if="feedback.length === 0" class="p-6 bg-surface">
              <Body class="text-ink/60 text-sm">No feedback yet.</Body>
            </UiCard>
            <UiCard v-else class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li v-for="fb in feedback" :key="fb.id" class="px-5 py-4">
                  <p class="text-sm text-ink whitespace-pre-line leading-relaxed">
                    {{ fb.content }}
                  </p>
                  <p class="font-mono text-xs text-ink/50 tabular-nums mt-2">
                    {{ fmtDate(fb.submittedAt) }}
                  </p>
                </li>
              </ul>
            </UiCard>
          </div>
        </template>
      </Container>
    </Section>

    <TutorSessionInspector
      :show="showInspector"
      :session-id="inspectingSessionId || ''"
      :student-name="student?.displayName || 'Student'"
      @close="closeInspector"
    />
  </div>
</template>
