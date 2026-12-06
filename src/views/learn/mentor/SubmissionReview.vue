<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import WorkspaceSubmissionView from '../../../components/learn/workbench/WorkspaceSubmissionView.vue';
import Body from '../../../components/ui/Body.vue';
import Container from '../../../components/ui/Container.vue';
import Section from '../../../components/ui/Section.vue';
import UiButton from '../../../components/ui/UiButton.vue';
import UiCard from '../../../components/ui/UiCard.vue';
import {
  SubmissionService,
  gradeSubmission,
  toMillis,
  type TimestampLike,
} from '../../../services/learn';
import { MentorService, type MentorStudentProfile } from '../../../services/mentor';
import type { AssignmentSubmission } from '../../../services/types';

const route = useRoute();
const router = useRouter();

const loading = ref(true);
const submission = ref<AssignmentSubmission | null>(null);
const student = ref<MentorStudentProfile | null>(null);
const error = ref<string | null>(null);

const grade = ref<number | null>(null);
const comment = ref('');
const saving = ref(false);

async function load() {
  loading.value = true;
  try {
    const id = route.params.id as string;
    const s = await SubmissionService.getSubmission(id);
    if (!s) {
      error.value = 'Submission not found.';
      return;
    }
    submission.value = s;
    student.value = await MentorService.getStudentProfile(s.studentId);
    grade.value = s.grade ?? null;
    comment.value = s.mentorComment ?? '';
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load.';
  } finally {
    loading.value = false;
  }
}

async function save(status: 'returned' | 'graded') {
  if (!submission.value || saving.value) return;
  saving.value = true;
  error.value = null;
  try {
    await gradeSubmission({
      submissionId: submission.value.id ?? '',
      grade: status === 'graded' && grade.value !== null ? grade.value : undefined,
      mentorComment: comment.value.trim() || undefined,
      status,
    });
    router.push({
      name: 'learn-mentor-student',
      params: { studentId: submission.value.studentId },
    });
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Save failed.';
  } finally {
    saving.value = false;
  }
}

function fmtDate(value: TimestampLike) {
  return new Date(toMillis(value)).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

onMounted(load);
</script>

<template>
  <div class="flex flex-col min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          :to="
            submission
              ? { name: 'learn-mentor-student', params: { studentId: submission.studentId } }
              : '/mentor'
          "
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Back to student
        </RouterLink>
        <template v-if="submission">
          <h1
            class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2 capitalize"
          >
            {{ submission.assignmentSlug.replace(/-/g, ' ') }}
          </h1>
          <p class="font-mono text-xs text-ink/60 tabular-nums">
            Review submission<template v-if="student">
              | From {{ student.displayName || student.email }}</template
            >
            | {{ fmtDate(submission.submittedAt) }}
          </p>
        </template>
        <h1
          v-else-if="loading"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Loading submission…
        </h1>
        <h1
          v-else
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Submission unavailable
        </h1>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-3xl flex flex-col gap-6">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error && !submission" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="submission">
          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-4">Student's submission</h2>
            <WorkspaceSubmissionView
              v-if="submission.workspacePayload"
              :payload="submission.workspacePayload"
              class="mb-5"
            />
            <p
              v-if="submission.textContent"
              class="text-sm text-ink/85 whitespace-pre-line mb-4 leading-relaxed"
            >
              {{ submission.textContent }}
            </p>
            <div class="flex flex-col gap-2">
              <a
                v-if="submission.fileUrl"
                :href="submission.fileUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-2 text-sm text-brand-violet hover:underline w-fit focus-ring-brand"
              >
                <Icon icon="lucide:paperclip" width="14" />
                {{ submission.fileName || 'Download file' }}
              </a>
              <a
                v-if="submission.linkUrl"
                :href="submission.linkUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-2 text-sm text-brand-violet hover:underline w-fit focus-ring-brand"
              >
                <Icon icon="lucide:external-link" width="14" />
                {{ submission.linkUrl }}
              </a>
            </div>
          </UiCard>

          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-5">Your review</h2>
            <form class="flex flex-col gap-5" @submit.prevent="save('graded')">
              <div class="flex flex-col gap-2">
                <label for="review-grade" class="text-sm font-medium text-ink">
                  Grade <span class="text-ink/50 font-normal">(optional, 0–100)</span>
                </label>
                <input
                  id="review-grade"
                  v-model.number="grade"
                  name="grade"
                  type="number"
                  min="0"
                  max="100"
                  class="w-36 min-h-11 px-4 py-2 rounded-xl border hairline-ink bg-paper text-sm text-ink tabular-nums focus:border-brand-violet focus-ring-brand"
                />
              </div>
              <div class="flex flex-col gap-2">
                <label for="review-comment" class="text-sm font-medium text-ink">Comment</label>
                <textarea
                  id="review-comment"
                  v-model="comment"
                  name="comment"
                  rows="6"
                  placeholder="What did the student do well? What's the next step?"
                  class="w-full px-4 py-3 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand resize-y"
                />
              </div>
              <p v-if="error" class="text-sm text-rose-700 dark:text-rose-300" role="alert">
                {{ error }}
              </p>
              <div class="flex flex-wrap gap-2">
                <UiButton type="submit" variant="primary" :disabled="saving">
                  <Icon
                    v-if="saving"
                    icon="lucide:loader-2"
                    width="14"
                    class="animate-spin mr-1.5"
                  />
                  <Icon v-else icon="lucide:check" width="14" class="mr-1.5" />
                  {{ saving ? 'Saving…' : 'Submit grade' }}
                </UiButton>
                <UiButton variant="secondary" :disabled="saving" @click="save('returned')">
                  Return for revision
                </UiButton>
              </div>
            </form>
          </UiCard>
        </template>
      </Container>
    </Section>
  </div>
</template>
