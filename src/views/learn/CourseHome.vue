<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiCard from '../../components/ui/UiCard.vue';
import { useAuth } from '../../composables/useAuth';
import {
  CohortService,
  CourseService,
  EnrollmentService,
  ProgressService,
  SessionService,
  completionFraction,
  toMillis,
} from '../../services/learn';
import type {
  CmsAssignmentSpec,
  CmsCourse,
  CmsLesson,
  CmsModule,
  Cohort,
  Enrollment,
  LessonProgress,
  LiveSession,
} from '../../services/types';

const { user } = useAuth();
const route = useRoute();

const loading = ref(true);
const error = ref<string | null>(null);
const course = ref<CmsCourse | null>(null);
const courseOptions = ref<{ slug: string; title: string }[]>([]);
const cohort = ref<Cohort | null>(null);
const enrollment = ref<Enrollment | null>(null);
const modules = ref<
  { module: CmsModule; lessons: CmsLesson[]; assignments: CmsAssignmentSpec[] }[]
>([]);
const progress = ref<LessonProgress[]>([]);
const upcoming = ref<LiveSession[]>([]);

let progressUnsub: (() => void) | null = null;
let loadSequence = 0;

const totalLessons = computed(() => modules.value.reduce((acc, m) => acc + m.lessons.length, 0));
const fraction = computed(() => completionFraction(progress.value, totalLessons.value));
const completedSlugs = computed(
  () => new Set(progress.value.filter((p) => p.status === 'completed').map((p) => p.lessonSlug)),
);

function lessonStatus(lesson: CmsLesson) {
  return completedSlugs.value.has(lesson.slug) ? 'completed' : 'pending';
}

async function load() {
  if (!user.value) return;
  const sequence = ++loadSequence;
  progressUnsub?.();
  progressUnsub = null;
  loading.value = true;
  error.value = null;
  course.value = null;
  cohort.value = null;
  enrollment.value = null;
  modules.value = [];
  progress.value = [];
  upcoming.value = [];
  try {
    const enrollments = await EnrollmentService.getActiveForStudent(user.value.uid);
    if (sequence !== loadSequence) return;
    if (enrollments.length === 0) {
      error.value = 'You are not enrolled in any active course yet.';
      return;
    }

    const courseSlugs = [...new Set(enrollments.map((item) => item.courseSlug))];
    const requestedSlug = typeof route.params.slug === 'string' ? route.params.slug : null;
    const selectedSlug = requestedSlug ?? enrollments[0].courseSlug;
    const selectedEnrollment = enrollments.find((item) => item.courseSlug === selectedSlug);
    if (!selectedEnrollment) {
      courseOptions.value = courseSlugs.map((slug) => ({ slug, title: slug }));
      error.value = `You are not enrolled in "${selectedSlug}".`;
      return;
    }

    const [courses, selectedCohort] = await Promise.all([
      Promise.all(courseSlugs.map((slug) => CourseService.getCourseBySlug(slug))),
      CohortService.getCohort(selectedEnrollment.cohortId),
    ]);
    if (sequence !== loadSequence) return;

    courseOptions.value = courseSlugs.map((slug, index) => ({
      slug,
      title: courses[index]?.title ?? slug,
    }));
    const selectedCourse = courses[courseSlugs.indexOf(selectedSlug)];
    enrollment.value = selectedEnrollment;
    course.value = selectedCourse;
    cohort.value = selectedCohort;

    if (!selectedCourse) {
      error.value = `Course "${selectedSlug}" hasn't been mirrored from Contentful yet.`;
      return;
    }

    const mods = await CourseService.getModulesForCourse(selectedCourse);
    const hydrated = await Promise.all(
      mods.map(async (m) => ({
        module: m,
        lessons: await CourseService.getLessonsForModule(m),
        assignments: await CourseService.getAssignmentsForModule(m),
      })),
    );
    if (sequence !== loadSequence) return;
    modules.value = hydrated;

    if (cohort.value) {
      const sessions = await SessionService.upcomingForCohort(cohort.value.id ?? '', 3);
      if (sequence !== loadSequence) return;
      upcoming.value = sessions;
    }

    progressUnsub = ProgressService.subscribeProgressForEnrollment(
      enrollment.value.id ?? `${enrollment.value.studentId}_${enrollment.value.cohortId}`,
      enrollment.value.studentId,
      (p) => {
        if (sequence === loadSequence) progress.value = p;
      },
    );
  } catch (err) {
    if (sequence === loadSequence) {
      error.value = (err as { message?: string }).message ?? 'Failed to load course.';
    }
  } finally {
    if (sequence === loadSequence) loading.value = false;
  }
}

function fmtSession(s: LiveSession) {
  const ms = toMillis(s.startsAt);
  return new Date(ms).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
watch(
  () => route.params.slug,
  () => void load(),
);
onUnmounted(() => {
  loadSequence++;
  if (progressUnsub) progressUnsub();
});
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container>
        <template v-if="course">
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-3">
            {{ course.title }}
          </h1>
          <Body class="text-ink/75 max-w-2xl">{{ course.summary }}</Body>
          <p class="font-mono text-xs text-ink/60 tabular-nums mt-3">
            <template v-if="cohort">{{ cohort.name }} | </template>
            {{ completedSlugs.size }} of {{ totalLessons }} lessons complete ({{
              Math.round(fraction * 100)
            }}%)
          </p>
          <nav v-if="courseOptions.length > 1" aria-label="Your active courses" class="mt-6">
            <p class="text-sm font-medium text-ink mb-2">Your active courses</p>
            <div class="flex flex-wrap gap-2">
              <RouterLink
                v-for="option in courseOptions"
                :key="option.slug"
                :to="{ name: 'learn-course', params: { slug: option.slug } }"
                :aria-current="option.slug === course.slug ? 'page' : undefined"
                class="rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors focus-ring-brand"
                :class="
                  option.slug === course.slug
                    ? 'border-brand-violet bg-brand-violet/10 text-brand-violet'
                    : 'hairline-ink bg-surface text-ink hover:border-brand-violet'
                "
              >
                {{ option.title }}
              </RouterLink>
            </div>
          </nav>
        </template>
        <template v-else-if="loading">
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            Loading course…
          </h1>
        </template>
        <template v-else>
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            No course yet
          </h1>
        </template>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="flex flex-col gap-10">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon
            icon="lucide:loader-2"
            width="24"
            class="animate-spin text-brand-violet mx-auto mb-3"
          />
          <Body class="text-ink/60 text-sm">Loading course…</Body>
        </UiCard>

        <UiCard v-else-if="error" class="p-6 bg-surface" role="alert">
          <div class="flex items-start gap-3">
            <Icon icon="lucide:info" width="20" class="text-ink/50 mt-0.5 shrink-0" />
            <Body class="text-ink/75 text-sm">{{ error }}</Body>
          </div>
        </UiCard>

        <template v-else-if="course">
          <!-- Progress -->
          <UiCard class="p-6 md:p-8 bg-surface">
            <div class="flex items-baseline justify-between mb-3">
              <h2 class="font-display text-lg font-semibold text-ink">Progress</h2>
              <span class="font-mono text-sm font-semibold text-ink tabular-nums">
                {{ Math.round(fraction * 100) }}%
              </span>
            </div>
            <div
              class="w-full h-2 bg-ink/10 rounded-full overflow-hidden"
              role="progressbar"
              :aria-valuenow="Math.round(fraction * 100)"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Course completion progress"
            >
              <div
                class="h-full bg-brand-violet transition-all"
                :style="{ width: `${fraction * 100}%` }"
              ></div>
            </div>
            <p class="font-mono text-xs text-ink/60 tabular-nums mt-2.5">
              {{ completedSlugs.size }} of {{ totalLessons }} lessons complete
            </p>
          </UiCard>

          <!-- Upcoming session -->
          <UiCard v-if="upcoming.length > 0" class="p-6 md:p-8 bg-surface">
            <div class="flex items-baseline justify-between gap-4 mb-3">
              <h2 class="font-display text-lg font-semibold text-ink">Upcoming session</h2>
              <RouterLink
                :to="{ name: 'learn-sessions' }"
                class="text-xs font-medium text-brand-violet hover:underline focus-ring-brand"
              >
                See all sessions
              </RouterLink>
            </div>
            <RouterLink
              :to="{ name: 'learn-session', params: { id: upcoming[0].id } }"
              class="flex items-start justify-between gap-4 hover:bg-ink/[0.03] -mx-3 px-3 py-2.5 rounded-xl transition-colors focus-ring-brand"
            >
              <div>
                <div class="font-medium text-ink">{{ upcoming[0].title }}</div>
                <div class="font-mono text-xs text-ink/60 tabular-nums mt-1">
                  {{ fmtSession(upcoming[0]) }}
                </div>
              </div>
              <Icon icon="lucide:chevron-right" width="20" class="text-ink/40 mt-1 shrink-0" />
            </RouterLink>
          </UiCard>

          <!-- Modules + lessons -->
          <div class="flex flex-col gap-8">
            <div v-for="(m, idx) in modules" :key="m.module.slug">
              <div class="mb-3">
                <h2 class="font-display text-xl font-semibold text-ink mb-1">
                  {{ m.module.title }}
                </h2>
                <p class="font-mono text-xs text-ink/60 tabular-nums">
                  Module {{ idx + 1 }} | {{ m.lessons.length }}
                  {{ m.lessons.length === 1 ? 'lesson' : 'lessons' }}
                </p>
                <Body v-if="m.module.summary" class="text-ink/75 text-sm mt-2">
                  {{ m.module.summary }}
                </Body>
              </div>
              <UiCard class="p-0 bg-surface overflow-hidden">
                <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                  <li v-for="lesson in m.lessons" :key="lesson.slug">
                    <RouterLink
                      :to="{
                        name: 'learn-lesson',
                        params: { slug: lesson.slug },
                        query: { course: course.slug },
                      }"
                      class="flex items-center gap-3 px-5 py-4 hover:bg-ink/[0.03] transition-colors focus-ring-brand"
                    >
                      <Icon
                        :icon="
                          lessonStatus(lesson) === 'completed'
                            ? 'lucide:check-circle-2'
                            : 'lucide:circle'
                        "
                        width="18"
                        :class="
                          lessonStatus(lesson) === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-ink/35'
                        "
                      />
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium text-ink truncate">{{ lesson.title }}</div>
                        <div
                          v-if="lesson.estimatedMinutes"
                          class="font-mono text-xs text-ink/60 tabular-nums mt-0.5"
                        >
                          {{ lesson.estimatedMinutes }} min
                        </div>
                      </div>
                      <Icon icon="lucide:chevron-right" width="16" class="text-ink/35 shrink-0" />
                    </RouterLink>
                  </li>
                  <li v-for="a in m.assignments" :key="a.slug">
                    <RouterLink
                      :to="{
                        name: 'learn-assignment',
                        params: { slug: a.slug },
                        query: { course: course.slug },
                      }"
                      class="flex items-center gap-3 px-5 py-4 hover:bg-ink/[0.03] transition-colors focus-ring-brand"
                    >
                      <Icon icon="lucide:file-edit" width="18" class="text-ink/45 shrink-0" />
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium text-ink truncate">{{ a.title }}</div>
                        <div class="font-mono text-xs text-ink/60 mt-0.5">
                          Assignment | {{ a.submissionType.replace(/_/g, ' ') }}
                        </div>
                      </div>
                      <Icon icon="lucide:chevron-right" width="16" class="text-ink/35 shrink-0" />
                    </RouterLink>
                  </li>
                  <li
                    v-if="m.lessons.length === 0 && (!m.assignments || m.assignments.length === 0)"
                    class="px-5 py-4 text-sm text-ink/60"
                  >
                    No lessons in this module yet.
                  </li>
                </ul>
              </UiCard>
            </div>
          </div>
        </template>
      </Container>
    </Section>
  </div>
</template>
