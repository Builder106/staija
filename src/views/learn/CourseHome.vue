<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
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

const allLessons = computed(() => modules.value.flatMap((m) => m.lessons));
const totalLessons = computed(() => allLessons.value.length);
const fraction = computed(() => completionFraction(progress.value, totalLessons.value));
const percent = computed(() => Math.round(fraction.value * 100));
const completedSlugs = computed(
  () => new Set(progress.value.filter((p) => p.status === 'completed').map((p) => p.lessonSlug)),
);
const nextLesson = computed(
  () =>
    allLessons.value.find((l) => !completedSlugs.value.has(l.slug)) ?? allLessons.value[0] ?? null,
);
const programTheme = computed(() =>
  enrollment.value?.program === 'dynamerge' || course.value?.program === 'dynamerge'
    ? 'dynamerge'
    : 'stepup',
);

function lessonStatus(lesson: CmsLesson) {
  return completedSlugs.value.has(lesson.slug) ? 'completed' : 'pending';
}

function padIndex(n: number) {
  return String(n).padStart(2, '0');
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
  <div class="course-desk" :data-program="programTheme">
    <div class="course-primary">
      <header class="course-head">
        <template v-if="course">
          <h1 class="lms-display">{{ course.title }}</h1>
          <p class="lms-lede">{{ course.summary }}</p>
          <p class="lms-meta course-meta">
            <template v-if="cohort">{{ cohort.name }} | </template>
            {{ completedSlugs.size }} of {{ totalLessons }} lessons complete ({{ percent }}%)
          </p>

          <nav v-if="courseOptions.length > 1" aria-label="Your active courses" class="lms-tabs">
            <RouterLink
              v-for="option in courseOptions"
              :key="option.slug"
              :to="{ name: 'learn-course', params: { slug: option.slug } }"
              :aria-current="option.slug === course.slug ? 'page' : undefined"
              class="lms-tab"
            >
              {{ option.title }}
            </RouterLink>
          </nav>
        </template>
        <h1 v-else-if="loading" class="lms-display">Loading course…</h1>
        <h1 v-else class="lms-display">No course yet</h1>
      </header>

      <div v-if="loading" class="course-state" role="status">
        <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
        <span class="lms-meta">Loading your curriculum…</span>
      </div>

      <div v-else-if="error" class="course-state lms-error" role="alert">
        <Icon icon="lucide:info" width="18" />
        <span>{{ error }}</span>
      </div>

      <template v-else-if="course">
        <!-- Mobile quick-resume + linear thread progress -->
        <section class="mobile-progress">
          <div class="mobile-progress-head">
            <span class="lms-meta">Progress</span>
            <span class="lms-meta">{{ percent }}%</span>
          </div>
          <div
            class="thread-bar"
            role="progressbar"
            :aria-valuenow="percent"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="Course completion progress"
          >
            <div class="thread-bar-fill" :style="{ width: `${percent}%` }" />
          </div>
          <RouterLink
            v-if="nextLesson"
            :to="{
              name: 'learn-lesson',
              params: { slug: nextLesson.slug },
              query: { course: course.slug },
            }"
            class="lms-action mobile-resume"
          >
            {{ completedSlugs.size > 0 ? 'Continue' : 'Start' }}: {{ nextLesson.title }}
          </RouterLink>
        </section>

        <!-- Modules & hairline lesson rows -->
        <div class="chapters">
          <section v-for="(m, idx) in modules" :key="m.module.slug" class="chapter">
            <div class="chapter-head">
              <span class="chapter-index lms-num">{{ padIndex(idx + 1) }}</span>
              <div>
                <h2 class="lms-title">{{ m.module.title }}</h2>
                <p class="lms-meta chapter-meta">
                  Module {{ idx + 1 }} | {{ m.lessons.length }}
                  {{ m.lessons.length === 1 ? 'lesson' : 'lessons' }}
                </p>
                <p v-if="m.module.summary" class="chapter-summary">{{ m.module.summary }}</p>
              </div>
            </div>

            <ul class="lms-rows">
              <li v-for="lesson in m.lessons" :key="lesson.slug">
                <RouterLink
                  :to="{
                    name: 'learn-lesson',
                    params: { slug: lesson.slug },
                    query: { course: course.slug },
                  }"
                  class="lms-row"
                >
                  <span
                    class="lesson-node"
                    :class="{
                      'is-done': lessonStatus(lesson) === 'completed',
                      'is-next':
                        nextLesson?.slug === lesson.slug && lessonStatus(lesson) !== 'completed',
                    }"
                    aria-hidden="true"
                  >
                    <Icon
                      v-if="lessonStatus(lesson) === 'completed'"
                      icon="lucide:check"
                      width="13"
                    />
                  </span>
                  <div class="row-copy">
                    <span class="lms-row-title">{{ lesson.title }}</span>
                  </div>
                  <span v-if="lesson.estimatedMinutes" class="lms-meta row-tail">
                    {{ lesson.estimatedMinutes }} min
                  </span>
                </RouterLink>
              </li>

              <li v-for="a in m.assignments" :key="a.slug">
                <RouterLink
                  :to="{
                    name: 'learn-assignment',
                    params: { slug: a.slug },
                    query: { course: course.slug },
                  }"
                  class="lms-row"
                >
                  <span class="lesson-node is-assignment" aria-hidden="true">
                    <Icon icon="lucide:file-edit" width="13" />
                  </span>
                  <div class="row-copy">
                    <span class="lms-row-title">{{ a.title }}</span>
                    <span class="lms-meta row-sub">
                      Assignment | {{ a.submissionType.replace(/_/g, ' ') }}
                    </span>
                  </div>
                  <Icon icon="lucide:arrow-right" width="16" class="row-arrow" />
                </RouterLink>
              </li>

              <li
                v-if="m.lessons.length === 0 && (!m.assignments || m.assignments.length === 0)"
                class="empty-row lms-meta"
              >
                No lessons in this module yet.
              </li>
            </ul>
          </section>
        </div>
      </template>
    </div>

    <!-- Desktop sticky right rail: the live Progress Thread -->
    <aside v-if="course && !loading && !error" class="thread-rail" aria-label="Course progress">
      <div class="rail-sticky">
        <div class="rail-figure">
          <span class="rail-percent">{{ percent }}%</span>
          <p class="lms-meta">{{ completedSlugs.size }} of {{ totalLessons }} lessons complete</p>
        </div>

        <RouterLink
          v-if="nextLesson"
          :to="{
            name: 'learn-lesson',
            params: { slug: nextLesson.slug },
            query: { course: course.slug },
          }"
          class="lms-action rail-continue"
        >
          {{ completedSlugs.size > 0 ? 'Continue' : 'Begin' }}
        </RouterLink>
        <p v-if="nextLesson" class="rail-next-label">{{ nextLesson.title }}</p>

        <!-- Vertical lesson thread -->
        <ol v-if="allLessons.length > 0" class="constellation" aria-label="Lesson map">
          <li
            v-for="lesson in allLessons"
            :key="lesson.slug"
            class="constellation-item"
            :class="{
              'is-done': lessonStatus(lesson) === 'completed',
              'is-next': nextLesson?.slug === lesson.slug && lessonStatus(lesson) !== 'completed',
            }"
          >
            <RouterLink
              :to="{
                name: 'learn-lesson',
                params: { slug: lesson.slug },
                query: { course: course.slug },
              }"
              class="constellation-link"
            >
              <span class="constellation-node" aria-hidden="true" />
              <span class="constellation-title">{{ lesson.title }}</span>
            </RouterLink>
          </li>
        </ol>

        <!-- Upcoming live session -->
        <div v-if="upcoming.length > 0" class="rail-session">
          <div class="rail-session-head">
            <span class="lms-meta">Upcoming session</span>
            <RouterLink :to="{ name: 'learn-sessions' }" class="lms-thread rail-all">
              All sessions
            </RouterLink>
          </div>
          <RouterLink
            :to="{ name: 'learn-session', params: { id: upcoming[0].id } }"
            class="rail-session-link"
          >
            <span class="rail-session-title lms-thread">{{ upcoming[0].title }}</span>
            <span class="lms-meta">{{ fmtSession(upcoming[0]) }}</span>
          </RouterLink>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.course-desk {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(3rem, 2rem + 4vw, 6rem);
  max-width: 78rem;
  margin: 0 auto;
}

.course-desk[data-program='dynamerge'] {
  --l-accent: #5edbe7;
  --l-accent-text: #7be5ef;
}

@media (min-width: 1024px) {
  .course-desk {
    grid-template-columns: minmax(0, 1fr) 19rem;
    align-items: start;
  }
}

.course-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}

.course-meta {
  margin-top: 1.15rem;
}

.course-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}

.mobile-progress {
  margin-top: 2rem;
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}

.mobile-progress-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.65rem;
}

.thread-bar {
  width: 100%;
  height: 3px;
  background: var(--l-line);
  overflow: hidden;
}

.thread-bar-fill {
  height: 100%;
  background: var(--l-accent);
  transition: width 0.5s var(--l-ease);
}

.mobile-resume {
  margin-top: 1.25rem;
}

@media (min-width: 1024px) {
  .mobile-progress {
    display: none;
  }
}

.chapters {
  display: grid;
  gap: clamp(3rem, 2.5rem + 3vh, 4.75rem);
  margin-top: clamp(2.5rem, 2rem + 2vh, 3.75rem);
}

.chapter-head {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: baseline;
  gap: 1.1rem;
}

.chapter-index {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--l-accent-text);
}

.chapter-meta {
  margin-top: 0.35rem;
}

.chapter-summary {
  margin-top: 0.65rem;
  max-width: 40rem;
  color: var(--l-prose);
  font-size: 0.98rem;
}

.lesson-node {
  width: 1.4rem;
  height: 1.4rem;
  border-radius: 999px;
  border: 1.5px solid var(--l-line-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--l-ground);
  flex-shrink: 0;
  transition:
    border-color 0.25s var(--l-ease),
    background-color 0.25s var(--l-ease);
}

.lesson-node.is-done {
  background: var(--l-accent);
  border-color: var(--l-accent);
  color: #160a33;
}

.lesson-node.is-next {
  border-color: var(--l-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--l-accent) 22%, transparent);
}

.lesson-node.is-assignment {
  border-radius: 0.35rem;
  color: var(--l-muted);
}

.row-copy {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
}

.row-sub {
  display: block;
}

.row-tail {
  white-space: nowrap;
}

.row-arrow {
  color: var(--l-muted);
  flex-shrink: 0;
}

.empty-row {
  padding: 1.25rem 0;
}

/* ---------- Right Progress Thread Rail ---------- */

.thread-rail {
  display: none;
}

@media (min-width: 1024px) {
  .thread-rail {
    display: block;
  }
}

.rail-sticky {
  position: sticky;
  top: 2.5rem;
  padding-left: 1.75rem;
  border-left: 1px solid var(--l-line);
}

.rail-percent {
  display: block;
  font-family: var(--l-display);
  font-size: 3.4rem;
  line-height: 0.95;
  color: var(--l-accent-text);
  font-variant-numeric: tabular-nums;
  margin-bottom: 0.45rem;
}

.rail-continue {
  margin-top: 1.25rem;
}

.rail-next-label {
  margin-top: 0.25rem;
  font-size: 0.92rem;
  color: var(--l-prose);
}

.constellation {
  list-style: none;
  margin: 2rem 0 0;
  padding: 0;
  position: relative;
}

.constellation::before {
  content: '';
  position: absolute;
  left: 0.3125rem;
  top: 0.65rem;
  bottom: 0.65rem;
  width: 1px;
  background: var(--l-line);
}

.constellation-item {
  position: relative;
}

.constellation-link {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 0.42rem 0;
  text-decoration: none;
  color: var(--l-muted);
  font-size: 0.875rem;
  line-height: 1.35;
  transition: color 0.25s var(--l-ease);
}

.constellation-link:hover,
.constellation-link:focus-visible {
  color: var(--l-ink);
}

.constellation-node {
  width: 0.6875rem;
  height: 0.6875rem;
  border-radius: 999px;
  background: var(--l-ground);
  border: 1.5px solid var(--l-line-strong);
  flex-shrink: 0;
  position: relative;
  z-index: 1;
}

.constellation-item.is-done .constellation-node {
  background: var(--l-accent);
  border-color: var(--l-accent);
}

.constellation-item.is-done .constellation-link {
  color: var(--l-prose);
}

.constellation-item.is-next .constellation-node {
  border-color: var(--l-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--l-accent) 26%, transparent);
}

.constellation-item.is-next .constellation-link {
  color: var(--l-ink);
  font-weight: 600;
}

.constellation-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rail-session {
  margin-top: 2.25rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--l-line);
}

.rail-session-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.65rem;
}

.rail-all {
  font-size: 0.8125rem;
  color: var(--l-accent-text);
}

.rail-session-link {
  display: grid;
  gap: 0.25rem;
  text-decoration: none;
}

.rail-session-title {
  font-family: var(--l-display);
  font-size: 1.1rem;
  color: var(--l-ink);
  justify-self: start;
}
</style>
