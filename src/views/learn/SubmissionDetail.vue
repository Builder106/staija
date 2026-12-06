<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { onMounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import WorkspaceSubmissionView from '../../components/learn/workbench/WorkspaceSubmissionView.vue';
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

onMounted(load);
</script>

<template>
  <article class="sub-desk">
    <header class="sub-head">
      <RouterLink
        :to="
          route.query.course
            ? { name: 'learn-course', params: { slug: route.query.course as string } }
            : '/learn'
        "
        class="lms-back"
      >
        <Icon icon="lucide:arrow-left" width="15" /> Back to course
      </RouterLink>
      <template v-if="submission">
        <h1 class="lms-display capitalize">
          {{ submission.assignmentSlug.replace(/-/g, ' ') }}
        </h1>
        <p class="lms-meta sub-meta">Submission | {{ fmtDate(submission.submittedAt) }}</p>
      </template>
      <h1 v-else-if="loading" class="lms-display">Loading submission…</h1>
      <h1 v-else class="lms-display">Submission unavailable</h1>
    </header>

    <div v-if="loading" class="sub-state" role="status">
      <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
      <span class="lms-meta">Loading submission…</span>
    </div>

    <div v-else-if="error" class="sub-state lms-error" role="alert">
      <Icon icon="lucide:alert-circle" width="18" />
      <span>{{ error }}</span>
    </div>

    <template v-else-if="submission">
      <section class="lms-panel">
        <h2 class="lms-title">Review status</h2>
        <dl class="sub-dl">
          <div class="sub-dl-row">
            <dt>Status</dt>
            <dd class="capitalize" :class="submission.status === 'graded' ? 'lms-ok' : ''">
              {{ submission.status }}
            </dd>
          </div>
          <div class="sub-dl-row">
            <dt>Submitted</dt>
            <dd class="lms-num">{{ fmtDate(submission.submittedAt) }}</dd>
          </div>
          <div v-if="typeof submission.grade === 'number'" class="sub-dl-row">
            <dt>Grade</dt>
            <dd class="lms-num sub-grade">{{ submission.grade }}</dd>
          </div>
        </dl>

        <div v-if="submission.status !== 'submitted'" class="sub-review">
          <h3 class="lms-heading">Mentor review</h3>
          <p v-if="submission.mentorComment" class="lms-prose sub-comment">
            {{ submission.mentorComment }}
          </p>
          <p v-else-if="typeof submission.grade !== 'number'" class="lms-meta">
            Your mentor returned the submission without a written comment.
          </p>
          <p v-if="submission.gradedAt" class="lms-meta sub-reviewed-at">
            Reviewed {{ fmtDate(submission.gradedAt) }}
          </p>
        </div>
      </section>

      <section class="lms-panel">
        <h2 class="lms-title">Your submission</h2>
        <WorkspaceSubmissionView
          v-if="submission.workspacePayload"
          :payload="submission.workspacePayload"
          class="mt-4"
        />
        <p v-if="submission.textContent" class="lms-prose sub-text">
          {{ submission.textContent }}
        </p>
        <div class="sub-links">
          <a
            v-if="submission.fileUrl"
            :href="submission.fileUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="lms-thread sub-link"
          >
            <Icon icon="lucide:paperclip" width="15" />
            {{ submission.fileName || 'Download file' }}
          </a>
          <a
            v-if="submission.linkUrl"
            :href="submission.linkUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="lms-thread sub-link"
          >
            <Icon icon="lucide:external-link" width="15" />
            {{ submission.linkUrl }}
          </a>
        </div>
      </section>
    </template>
  </article>
</template>

<style scoped>
.sub-desk {
  max-width: 48rem;
  margin: 0 auto;
}
.sub-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}
.sub-meta {
  margin-top: 1rem;
}
.sub-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.sub-dl {
  margin-top: 1.25rem;
  border-top: 1px solid var(--l-line);
}
.sub-dl-row {
  display: grid;
  grid-template-columns: 9rem 1fr;
  gap: 0.75rem;
  padding: 0.9rem 0;
  border-bottom: 1px solid var(--l-line);
  font-size: 0.98rem;
}
.sub-dl-row dt {
  color: var(--l-muted);
  font-weight: 500;
}
.sub-dl-row dd {
  color: var(--l-ink);
  font-weight: 600;
}
.sub-grade {
  color: var(--l-accent-text);
  font-size: 1.1rem;
}
.sub-review {
  margin-top: 1.75rem;
}
.sub-comment,
.sub-text {
  margin-top: 0.75rem;
  white-space: pre-line;
}
.sub-reviewed-at {
  margin-top: 0.65rem;
}
.sub-links {
  margin-top: 1.25rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}
.sub-link {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--l-accent-text);
}
</style>
