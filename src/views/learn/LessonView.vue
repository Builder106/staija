<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import QuizRunner from '../../components/learn/QuizRunner.vue';
import RichText from '../../components/learn/RichText.vue';
import StaijaTutorDrawer from '../../components/learn/StaijaTutorDrawer.vue';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiButton from '../../components/ui/UiButton.vue';
import UiCard from '../../components/ui/UiCard.vue';
import { useAuth } from '../../composables/useAuth';
import {
  CourseService,
  EnrollmentService,
  ProgressService,
  completeLesson,
} from '../../services/learn';
import type { CmsLesson, Enrollment, LessonProgress } from '../../services/types';

const route = useRoute();
const { user } = useAuth();

const loading = ref(true);
const error = ref<string | null>(null);
const lesson = ref<CmsLesson | null>(null);
const enrollment = ref<Enrollment | null>(null);
const progress = ref<LessonProgress[]>([]);
const marking = ref(false);
const tutorOpen = ref(false);

const lessonBodyPlain = computed(() => {
  if (!lesson.value?.body) return '';
  try {
    const doc = lesson.value.body as { content?: Array<{ content?: Array<{ value?: string }> }> };
    return (
      doc.content?.flatMap((c) => c.content?.map((inner) => inner.value || '') || []).join(' ') ||
      ''
    );
  } catch {
    return '';
  }
});

let progressUnsub: (() => void) | null = null;
let loadSequence = 0;

const completed = computed(() =>
  progress.value.some((p) => p.lessonSlug === lesson.value?.slug && p.status === 'completed'),
);

const quizId = computed(() => {
  const refId = lesson.value?.quiz?.sys?.id;
  if (refId) return refId;
  if (lesson.value?.completionCriteria === 'quiz_passed') {
    return lesson.value?.slug;
  }
  return null;
});

// Convert YouTube/Vimeo URLs to embeddable form. The Contentful field is
// a plain URL field; we accept watch-page links and rewrite to the
// embed URL so a paste from the address bar works.
const embedUrl = computed(() => {
  const url = lesson.value?.videoUrl;
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v');
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (u.hostname === 'youtu.be') {
      return `https://www.youtube.com/embed${u.pathname}`;
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.replace(/^\//, '');
      return `https://player.vimeo.com/video/${id}`;
    }
    return url;
  } catch {
    return url;
  }
});

async function load() {
  if (!user.value) return;
  const sequence = ++loadSequence;
  progressUnsub?.();
  progressUnsub = null;
  loading.value = true;
  error.value = null;
  lesson.value = null;
  enrollment.value = null;
  progress.value = [];
  const slug = route.params.slug as string;
  try {
    const [l, enrollments] = await Promise.all([
      CourseService.getLessonBySlug(slug),
      EnrollmentService.getActiveForStudent(user.value.uid),
    ]);
    if (sequence !== loadSequence) return;
    lesson.value = l;
    if (!l) {
      error.value = `Lesson "${slug}" not found.`;
      return;
    }
    if (enrollments.length === 0) {
      error.value = 'You are not enrolled in any active course.';
      return;
    }
    const requestedCourse = typeof route.query.course === 'string' ? route.query.course : null;
    const selectedEnrollment = requestedCourse
      ? enrollments.find((item) => item.courseSlug === requestedCourse)
      : enrollments[0];
    if (!selectedEnrollment) {
      error.value = `You are not enrolled in "${requestedCourse}".`;
      return;
    }
    enrollment.value = selectedEnrollment;
    progressUnsub = ProgressService.subscribeProgressForEnrollment(
      selectedEnrollment.id ?? `${selectedEnrollment.studentId}_${selectedEnrollment.cohortId}`,
      selectedEnrollment.studentId,
      (p) => {
        if (sequence === loadSequence) progress.value = p;
      },
    );
  } catch (err) {
    if (sequence === loadSequence) {
      error.value = (err as { message?: string }).message ?? 'Failed to load lesson.';
    }
  } finally {
    if (sequence === loadSequence) loading.value = false;
  }
}

async function markComplete() {
  if (!enrollment.value || !lesson.value || marking.value || completed.value) return;
  marking.value = true;
  try {
    await completeLesson({
      enrollmentId:
        enrollment.value.id ?? `${enrollment.value.studentId}_${enrollment.value.cohortId}`,
      lessonSlug: lesson.value.slug,
    });
    // The onSnapshot listener will update progress automatically.
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Could not mark complete.';
  } finally {
    marking.value = false;
  }
}

watch([() => route.params.slug, () => route.query.course], () => void load());

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
onUnmounted(() => {
  loadSequence++;
  if (progressUnsub) progressUnsub();
});
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          :to="
            enrollment
              ? { name: 'learn-course', params: { slug: enrollment.courseSlug } }
              : '/learn'
          "
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Back to course
        </RouterLink>
        <template v-if="lesson">
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            {{ lesson.title }}
          </h1>
          <p class="font-mono text-xs text-ink/60 tabular-nums">
            Lesson<template v-if="lesson.estimatedMinutes">
              | {{ lesson.estimatedMinutes }} min</template
            ><template v-if="completed"> | Completed</template>
          </p>
        </template>
        <h1
          v-else-if="loading"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Loading lesson…
        </h1>
        <h1
          v-else
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Lesson unavailable
        </h1>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-3xl flex flex-col gap-8">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="lesson">
          <!-- Video -->
          <div
            v-if="embedUrl"
            class="aspect-video rounded-2xl overflow-hidden bg-ink/5 border hairline-ink"
          >
            <iframe
              :src="embedUrl"
              :title="lesson.title"
              class="w-full h-full"
              allow="
                accelerometer;
                autoplay;
                clipboard-write;
                encrypted-media;
                gyroscope;
                picture-in-picture;
              "
              allowfullscreen
              loading="lazy"
            />
          </div>

          <!-- Body -->
          <UiCard class="p-6 md:p-10 bg-surface">
            <RichText :body="lesson.body" />
          </UiCard>

          <!-- Attachments -->
          <UiCard v-if="lesson.attachments && lesson.attachments.length > 0" class="p-6 bg-surface">
            <h2 class="font-display text-base font-semibold text-ink mb-3">Attachments</h2>
            <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
              <li
                v-for="att in lesson.attachments"
                :key="att.url"
                class="py-2.5 first:pt-0 last:pb-0"
              >
                <a
                  :href="att.url.startsWith('//') ? `https:${att.url}` : att.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-2 text-sm text-brand-violet hover:underline focus-ring-brand"
                >
                  <Icon icon="lucide:paperclip" width="14" />
                  {{ att.title || att.url.split('/').pop() }}
                </a>
              </li>
            </ul>
          </UiCard>

          <!-- Quiz assessment (if present) -->
          <QuizRunner
            v-if="quizId && enrollment"
            :quizId="quizId"
            :lessonSlug="lesson.slug"
            :enrollmentId="enrollment.id ?? `${enrollment.studentId}_${enrollment.cohortId}`"
            :studentId="enrollment.studentId"
          />

          <!-- Completion and AI Tutor action bar -->
          <div class="flex items-center justify-between gap-4 flex-wrap pt-2">
            <div v-if="lesson.completionCriteria !== 'quiz_passed'" class="flex items-center gap-3">
              <UiButton
                v-if="!completed"
                variant="primary"
                :disabled="marking"
                @click="markComplete"
              >
                <Icon
                  v-if="marking"
                  icon="lucide:loader-2"
                  width="14"
                  class="animate-spin mr-1.5"
                />
                <Icon v-else icon="lucide:check" width="14" class="mr-1.5" />
                {{ marking ? 'Marking…' : 'Mark complete' }}
              </UiButton>
              <span
                v-else
                class="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300"
              >
                <Icon icon="lucide:check-circle-2" width="16" />
                Completed
              </span>
            </div>
            <div v-else-if="completed" class="flex items-center gap-3">
              <span
                class="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300"
              >
                <Icon icon="lucide:check-circle-2" width="16" />
                Completed
              </span>
            </div>

            <UiButton
              variant="secondary"
              class="!bg-brand-violet/10 !text-brand-violet hover:!bg-brand-violet/15 border border-brand-violet/30"
              @click="tutorOpen = true"
            >
              <Icon icon="lucide:bot" width="16" class="mr-1.5" />
              Ask AI Tutor
            </UiButton>
          </div>

          <!-- StaijaTutorDrawer -->
          <StaijaTutorDrawer
            :open="tutorOpen"
            :lessonTitle="lesson.title"
            :lessonBodyPlain="lessonBodyPlain"
            @close="tutorOpen = false"
          />
        </template>
      </Container>
    </Section>
  </div>
</template>
