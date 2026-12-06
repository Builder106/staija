<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { onMounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiCard from '../../components/ui/UiCard.vue';
import { SubmissionService, toMillis, type TimestampLike } from '../../services/learn';
import type { AssignmentSubmission } from '../../services/types';

const route = useRoute();

const loading = ref(true);
const submission = ref<AssignmentSubmission | null>(null);
const error = ref<string | null>(null);

async function load() {
  loading.value = true;
  try {
    const id = route.params.id as string;
    const s = await SubmissionService.getSubmission(id);
    if (!s) error.value = 'Submission not found.';
    else submission.value = s;
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load submission.';
  } finally {
    loading.value = false;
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

const statusClass: Record<string, string> = {
  submitted: 'text-ink/70',
  returned: 'text-amber-700 dark:text-amber-300',
  graded: 'text-emerald-700 dark:text-emerald-300',
};

onMounted(load);
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          :to="
            route.query.course
              ? { name: 'learn-course', params: { slug: route.query.course as string } }
              : '/learn'
          "
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Back to course
        </RouterLink>
        <template v-if="submission">
          <h1
            class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2 capitalize"
          >
            {{ submission.assignmentSlug.replace(/-/g, ' ') }}
          </h1>
          <p class="font-mono text-xs text-ink/60 tabular-nums">
            Submission | {{ fmtDate(submission.submittedAt) }}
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

        <UiCard v-else-if="error" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="submission">
          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-4">Review status</h2>
            <dl
              class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18] border-t border-b hairline-ink"
            >
              <div class="py-3 grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-1 sm:gap-4 text-sm">
                <dt class="font-medium text-ink/60">Status</dt>
                <dd class="font-semibold capitalize" :class="statusClass[submission.status]">
                  {{ submission.status }}
                </dd>
              </div>
              <div class="py-3 grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-1 sm:gap-4 text-sm">
                <dt class="font-medium text-ink/60">Submitted</dt>
                <dd class="text-ink tabular-nums">{{ fmtDate(submission.submittedAt) }}</dd>
              </div>
              <div
                v-if="typeof submission.grade === 'number'"
                class="py-3 grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-1 sm:gap-4 text-sm"
              >
                <dt class="font-medium text-ink/60">Grade</dt>
                <dd class="font-mono font-semibold text-ink tabular-nums">
                  {{ submission.grade }}
                </dd>
              </div>
            </dl>

            <!-- Mentor feedback -->
            <div v-if="submission.status !== 'submitted'" class="mt-5">
              <h3 class="font-display text-base font-semibold text-ink mb-2">Mentor review</h3>
              <p
                v-if="submission.mentorComment"
                class="text-sm text-ink/85 whitespace-pre-line leading-relaxed"
              >
                {{ submission.mentorComment }}
              </p>
              <p v-else-if="typeof submission.grade !== 'number'" class="text-sm text-ink/60">
                Your mentor returned the submission without a written comment.
              </p>
              <p v-if="submission.gradedAt" class="font-mono text-xs text-ink/50 tabular-nums mt-2">
                Reviewed {{ fmtDate(submission.gradedAt) }}
              </p>
            </div>
          </UiCard>

          <!-- Student's submission content -->
          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-4">Your submission</h2>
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
        </template>
      </Container>
    </Section>
  </div>
</template>
