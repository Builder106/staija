<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import RichText from '../../components/learn/RichText.vue';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiButton from '../../components/ui/UiButton.vue';
import UiCard from '../../components/ui/UiCard.vue';
import { useAuth } from '../../composables/useAuth';
import { storage } from '../../config/firebase';
import {
  CourseService,
  EnrollmentService,
  SubmissionService,
  submitAssignment,
  toMillis,
  type TimestampLike,
} from '../../services/learn';
import type { AssignmentSubmission, CmsAssignmentSpec, Enrollment } from '../../services/types';

const route = useRoute();
const router = useRouter();
const { user } = useAuth();

const loading = ref(true);
const error = ref<string | null>(null);
const spec = ref<CmsAssignmentSpec | null>(null);
const enrollment = ref<Enrollment | null>(null);
const previousSubmissions = ref<AssignmentSubmission[]>([]);

const text = ref('');
const linkUrl = ref('');
const file = ref<File | null>(null);
const submitting = ref(false);

const accepts = computed(() => {
  if (!spec.value) return '';
  if (spec.value.acceptedFileTypes && spec.value.acceptedFileTypes.length > 0) {
    return spec.value.acceptedFileTypes.join(',');
  }
  return '';
});

const maxBytes = computed(() => (spec.value?.maxFileSizeMb ?? 10) * 1024 * 1024);

const submissionType = computed(() => spec.value?.submissionType ?? 'text');
const allowsText = computed(
  () => submissionType.value === 'text' || submissionType.value === 'text_or_file',
);
const allowsFile = computed(
  () => submissionType.value === 'file' || submissionType.value === 'text_or_file',
);
const allowsLink = computed(() => submissionType.value === 'link');

const canSubmit = computed(() => {
  if (submitting.value || !enrollment.value || !spec.value) return false;
  if (allowsText.value && text.value.trim().length > 0) return true;
  if (allowsFile.value && file.value) return true;
  if (allowsLink.value && linkUrl.value.trim().length > 0) return true;
  return false;
});

async function load() {
  if (!user.value) return;
  loading.value = true;
  error.value = null;
  const slug = route.params.slug as string;
  const requestedCourse = typeof route.query.course === 'string' ? route.query.course : null;
  try {
    const [s, enrollments] = await Promise.all([
      CourseService.getAssignmentSpecBySlug(slug),
      EnrollmentService.getActiveForStudent(user.value.uid),
    ]);
    spec.value = s;
    if (!s) {
      error.value = `Assignment "${slug}" not found.`;
      return;
    }
    if (enrollments.length === 0) {
      error.value = 'You are not enrolled in any active course.';
      return;
    }
    const selectedEnrollment = requestedCourse
      ? enrollments.find((item) => item.courseSlug === requestedCourse)
      : enrollments[0];
    if (!selectedEnrollment) {
      error.value = `You are not enrolled in "${requestedCourse}".`;
      return;
    }
    enrollment.value = selectedEnrollment;
    const enrollmentId =
      selectedEnrollment.id ?? `${selectedEnrollment.studentId}_${selectedEnrollment.cohortId}`;
    previousSubmissions.value = await SubmissionService.getSubmissionsForEnrollmentAndAssignment(
      enrollmentId,
      slug,
      user.value.uid,
    );
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load assignment.';
  } finally {
    loading.value = false;
  }
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (!f) return;
  if (f.size > maxBytes.value) {
    error.value = `File exceeds the ${spec.value?.maxFileSizeMb ?? 10} MB limit.`;
    input.value = '';
    return;
  }
  error.value = null;
  file.value = f;
}

async function handleSubmit() {
  if (!canSubmit.value || !enrollment.value || !spec.value || !user.value) return;
  submitting.value = true;
  error.value = null;
  try {
    const enrollmentId =
      enrollment.value.id ?? `${enrollment.value.studentId}_${enrollment.value.cohortId}`;

    let fileUrl: string | undefined;
    let fileName: string | undefined;
    if (file.value) {
      const safeName = file.value.name.replace(/[^A-Za-z0-9_.-]/g, '_');
      const path = `submissions/${user.value.uid}/${enrollmentId}/${Date.now()}-${safeName}`;
      const r = storageRef(storage, path);
      await uploadBytes(r, file.value);
      fileUrl = await getDownloadURL(r);
      fileName = file.value.name;
    }

    const result = await submitAssignment({
      enrollmentId,
      assignmentSlug: spec.value.slug,
      textContent: text.value.trim() || undefined,
      fileUrl,
      fileName,
      linkUrl: linkUrl.value.trim() || undefined,
    });

    router.push({
      name: 'learn-submission',
      params: { id: result.submissionId },
      query: enrollment.value.courseSlug ? { course: enrollment.value.courseSlug } : undefined,
    });
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Submission failed.';
  } finally {
    submitting.value = false;
  }
}

function fmtDate(value: TimestampLike) {
  return new Date(toMillis(value)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

watch([() => route.params.slug, () => route.query.course], () => void load());

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          :to="
            enrollment?.courseSlug
              ? { name: 'learn-course', params: { slug: enrollment.courseSlug } }
              : '/learn'
          "
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Back to course
        </RouterLink>
        <template v-if="spec">
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            {{ spec.title }}
          </h1>
          <p class="font-mono text-xs text-ink/60">
            Assignment | {{ submissionType.replace(/_/g, ' ') }}
          </p>
        </template>
        <h1
          v-else-if="loading"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Loading assignment…
        </h1>
        <h1
          v-else
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Assignment unavailable
        </h1>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-3xl flex flex-col gap-6">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error && !spec" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="spec">
          <!-- Instructions -->
          <UiCard class="p-6 md:p-10 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-4">Instructions</h2>
            <RichText :body="spec.instructions" />
          </UiCard>

          <!-- Previous submissions -->
          <UiCard v-if="previousSubmissions.length > 0" class="p-6 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Previous submissions</h2>
            <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
              <li v-for="s in previousSubmissions" :key="s.id">
                <RouterLink
                  :to="{ name: 'learn-submission', params: { id: s.id } }"
                  class="flex items-center gap-3 py-3.5 hover:bg-ink/[0.03] -mx-2 px-2 rounded-xl transition-colors focus-ring-brand"
                >
                  <Icon icon="lucide:file-check-2" width="16" class="text-ink/45 shrink-0" />
                  <div class="flex-1 text-sm flex flex-wrap items-baseline justify-between gap-2">
                    <span class="text-ink tabular-nums"
                      >Submitted {{ fmtDate(s.submittedAt) }}</span
                    >
                    <span
                      class="font-mono text-xs font-medium capitalize"
                      :class="
                        s.status === 'graded'
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : s.status === 'returned'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-ink/60'
                      "
                    >
                      {{ s.status }}
                    </span>
                  </div>
                  <Icon icon="lucide:chevron-right" width="14" class="text-ink/35 shrink-0" />
                </RouterLink>
              </li>
            </ul>
          </UiCard>

          <!-- Submit form -->
          <UiCard class="p-6 md:p-10 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-5">Submit your work</h2>
            <form class="flex flex-col gap-5" @submit.prevent="handleSubmit">
              <div v-if="allowsText" class="flex flex-col gap-2">
                <label for="assignment-response" class="text-sm font-medium text-ink">
                  Written response
                </label>
                <textarea
                  id="assignment-response"
                  v-model="text"
                  name="textContent"
                  rows="6"
                  placeholder="Type your response here…"
                  class="w-full px-4 py-3 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand resize-y"
                />
              </div>

              <div v-if="allowsFile" class="flex flex-col gap-2">
                <label for="assignment-file" class="text-sm font-medium text-ink">
                  File upload
                </label>
                <input
                  id="assignment-file"
                  name="file"
                  type="file"
                  :accept="accepts"
                  aria-describedby="assignment-file-hint"
                  class="block text-sm text-ink file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border hairline-ink file:bg-paper file:text-xs file:font-medium file:text-ink hover:file:bg-ink/5 focus-ring-brand"
                  @change="onFileChange"
                />
                <p id="assignment-file-hint" class="font-mono text-xs text-ink/60 tabular-nums">
                  Max {{ spec.maxFileSizeMb ?? 10 }} MB
                  <template v-if="spec.acceptedFileTypes && spec.acceptedFileTypes.length">
                    | accepts {{ spec.acceptedFileTypes.join(', ') }}
                  </template>
                </p>
                <p v-if="file" class="text-xs text-ink/75">Selected: {{ file.name }}</p>
              </div>

              <div v-if="allowsLink" class="flex flex-col gap-2">
                <label for="assignment-link" class="text-sm font-medium text-ink">
                  Submission link
                </label>
                <input
                  id="assignment-link"
                  v-model="linkUrl"
                  name="linkUrl"
                  type="url"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  placeholder="https://…"
                  class="w-full min-h-11 px-4 py-2.5 rounded-xl border hairline-ink bg-paper text-sm text-ink focus:border-brand-violet focus-ring-brand"
                />
              </div>

              <p v-if="error" class="text-sm text-rose-700 dark:text-rose-300" role="alert">
                {{ error }}
              </p>

              <UiButton type="submit" variant="primary" :disabled="!canSubmit">
                <Icon
                  v-if="submitting"
                  icon="lucide:loader-2"
                  width="14"
                  class="animate-spin mr-1.5"
                />
                <Icon v-else icon="lucide:upload" width="14" class="mr-1.5" />
                {{ submitting ? 'Submitting…' : 'Submit assignment' }}
              </UiButton>
            </form>
          </UiCard>
        </template>
      </Container>
    </Section>
  </div>
</template>
