<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import QuizRunner from '../../components/learn/QuizRunner.vue';
import RichText from '../../components/learn/RichText.vue';
import SankoreSigil, { type SankoreLens } from '../../components/learn/SankoreSigil.vue';
import StaijaTutorDrawer, {
  type SankoreProbeRequest,
} from '../../components/learn/StaijaTutorDrawer.vue';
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
const tutorExpanded = ref(false);
const probeRequest = ref<SankoreProbeRequest | null>(null);
const selectionPrompt = ref<{ text: string; top: number; left: number } | null>(null);
const lessonBodyEl = ref<HTMLElement | null>(null);
let probeSeq = 0;

function handleLessonSelection() {
  if (typeof window === 'undefined' || !lessonBodyEl.value) return;
  const sel = window.getSelection();
  const text = sel?.toString().trim() ?? '';
  if (text.length < 4 || text.length > 260 || !sel || sel.rangeCount === 0) {
    selectionPrompt.value = null;
    return;
  }
  const range = sel.getRangeAt(0);
  if (!lessonBodyEl.value.contains(range.commonAncestorContainer)) {
    selectionPrompt.value = null;
    return;
  }
  const rect = range.getBoundingClientRect();
  const hostRect = lessonBodyEl.value.getBoundingClientRect();
  selectionPrompt.value = {
    text,
    top: Math.max(0, rect.top - hostRect.top - 46),
    left: Math.min(
      Math.max(120, rect.left - hostRect.left + rect.width / 2),
      Math.max(140, hostRect.width - 120),
    ),
  };
}

function triggerProbe(lens: SankoreLens, autoSend: boolean) {
  if (!selectionPrompt.value) return;
  probeRequest.value = {
    id: ++probeSeq,
    text: selectionPrompt.value.text,
    lens,
    autoSend,
  };
  tutorOpen.value = true;
  selectionPrompt.value = null;
  window.getSelection()?.removeAllRanges();
}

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
  <div
    class="lesson-shell"
    :class="{ 'is-tutor-open': tutorOpen, 'is-tutor-expanded': tutorExpanded }"
    :data-program="enrollment?.program === 'dynamerge' ? 'dynamerge' : 'stepup'"
  >
    <article class="lesson-desk">
      <header class="lesson-head">
        <div class="lesson-topbar">
          <RouterLink
            :to="
              enrollment
                ? { name: 'learn-course', params: { slug: enrollment.courseSlug } }
                : '/learn'
            "
            class="lms-back"
          >
            <Icon icon="lucide:arrow-left" width="15" /> Back to course
          </RouterLink>

          <button
            v-if="lesson"
            type="button"
            class="lesson-tutor-toggle"
            :class="{ 'is-active': tutorOpen }"
            :aria-expanded="tutorOpen"
            @click="tutorOpen = !tutorOpen"
          >
            <SankoreSigil :size="18" class="toggle-sigil" />
            <span>{{ tutorOpen ? 'Close Sankoré' : 'Sankoré' }}</span>
          </button>
        </div>

        <template v-if="lesson">
          <h1 class="lms-display">{{ lesson.title }}</h1>
          <p class="lms-meta lesson-meta">
            Lesson<template v-if="lesson.estimatedMinutes">
              | {{ lesson.estimatedMinutes }} min</template
            ><template v-if="completed"> | <span class="lms-ok">Completed</span></template>
          </p>
        </template>
        <h1 v-else-if="loading" class="lms-display">Loading lesson…</h1>
        <h1 v-else class="lms-display">Lesson unavailable</h1>
      </header>

      <div v-if="loading" class="lesson-state" role="status">
        <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
        <span class="lms-meta">Loading lesson…</span>
      </div>

      <div v-else-if="error" class="lesson-state lms-error" role="alert">
        <Icon icon="lucide:alert-circle" width="18" />
        <span>{{ error }}</span>
      </div>

      <template v-else-if="lesson">
        <!-- Video -->
        <div v-if="embedUrl" class="lesson-video">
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

        <!-- Lesson body; highlighting text offers to ask Sankoré about it -->
        <div ref="lessonBodyEl" class="lesson-body lms-prose" @mouseup="handleLessonSelection">
          <div
            v-if="selectionPrompt"
            role="toolbar"
            aria-label="Ask Sankoré about the highlighted text"
            class="lesson-probe-bar"
            :style="{ top: `${selectionPrompt.top}px`, left: `${selectionPrompt.left}px` }"
          >
            <button
              type="button"
              class="probe-action"
              @mousedown.prevent="triggerProbe('standard', true)"
            >
              Explain it
            </button>
            <button
              type="button"
              class="probe-action"
              @mousedown.prevent="triggerProbe('diagram', true)"
            >
              Draw it
            </button>
            <button
              type="button"
              class="probe-action"
              @mousedown.prevent="triggerProbe('practice', true)"
            >
              Test me
            </button>
            <button
              type="button"
              class="probe-action is-quote"
              title="Ask your own question about this"
              aria-label="Ask your own question about this"
              @mousedown.prevent="triggerProbe('standard', false)"
            >
              <Icon icon="lucide:quote" width="13" />
            </button>
          </div>
          <RichText :body="lesson.body" />
        </div>

        <!-- Attachments -->
        <section v-if="lesson.attachments && lesson.attachments.length > 0" class="lms-panel">
          <h2 class="lms-heading">Attachments</h2>
          <ul class="lms-rows">
            <li v-for="att in lesson.attachments" :key="att.url">
              <a
                :href="att.url.startsWith('//') ? `https:${att.url}` : att.url"
                target="_blank"
                rel="noopener noreferrer"
                class="lms-row"
              >
                <Icon icon="lucide:paperclip" width="15" />
                <span class="lms-row-title">{{ att.title || att.url.split('/').pop() }}</span>
                <Icon icon="lucide:external-link" width="15" />
              </a>
            </li>
          </ul>
        </section>

        <!-- Quiz assessment -->
        <section v-if="quizId && enrollment" class="lms-panel">
          <QuizRunner
            :quizId="quizId"
            :lessonSlug="lesson.slug"
            :enrollmentId="enrollment.id ?? `${enrollment.studentId}_${enrollment.cohortId}`"
            :studentId="enrollment.studentId"
          />
        </section>

        <!-- Completion and AI Tutor actions -->
        <footer class="lesson-actions">
          <div v-if="lesson.completionCriteria !== 'quiz_passed'">
            <button
              v-if="!completed"
              type="button"
              class="lms-action"
              :disabled="marking"
              @click="markComplete"
            >
              {{ marking ? 'Marking…' : 'Mark complete' }}
            </button>
            <span v-else class="lesson-done lms-ok">
              <Icon icon="lucide:check-circle-2" width="18" />
              Completed
            </span>
          </div>
          <span v-else-if="completed" class="lesson-done lms-ok">
            <Icon icon="lucide:check-circle-2" width="18" />
            Completed
          </span>

          <button
            v-if="!tutorOpen"
            type="button"
            class="lms-action is-quiet"
            @click="tutorOpen = true"
          >
            Open Sankoré
          </button>
        </footer>
      </template>
    </article>

    <StaijaTutorDrawer
      v-if="lesson"
      :open="tutorOpen"
      :lessonTitle="lesson.title"
      :lessonBodyPlain="lessonBodyPlain"
      :courseTitle="enrollment?.courseSlug"
      :program="enrollment?.program"
      :probeRequest="probeRequest"
      @close="tutorOpen = false"
      @expanded-change="tutorExpanded = $event"
      @probe-handled="probeRequest = null"
    />
  </div>
</template>

<style scoped>
.lesson-shell {
  width: 100%;
  max-width: 48rem;
  margin: 0 auto;
  transition: max-width 0.25s ease;
}

.lesson-shell[data-program='dynamerge'] {
  --l-accent: #5edbe7;
  --l-accent-text: #7be5ef;
}

@media (min-width: 1024px) {
  .lesson-shell.is-tutor-open {
    max-width: 76rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 26rem;
    gap: clamp(2rem, 3.5vw, 3.5rem);
    align-items: start;
  }

  .lesson-shell.is-tutor-open.is-tutor-expanded {
    max-width: 86rem;
    grid-template-columns: minmax(0, 1fr) 36rem;
  }
}

.lesson-desk {
  min-width: 0;
}

.lesson-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.lesson-topbar .lms-back {
  margin-bottom: 0;
}

.lesson-tutor-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--l-muted);
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 0.78rem;
  cursor: pointer;
  transition: color 0.15s ease;
}

.lesson-tutor-toggle:hover,
.lesson-tutor-toggle.is-active {
  color: var(--l-accent-text);
}

.toggle-sigil {
  color: var(--sk-accent-text);
}

.lesson-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}

.lesson-meta {
  margin-top: 1rem;
}

.lesson-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}

.lesson-video {
  aspect-ratio: 16 / 9;
  margin-top: 2.25rem;
  border-radius: 1rem;
  overflow: hidden;
  border: 1px solid var(--l-line);
  background: rgba(14, 6, 36, 0.7);
}

.lesson-body {
  position: relative;
  margin-top: 2.5rem;
}

.lesson-probe-bar {
  position: absolute;
  transform: translateX(-50%);
  z-index: 25;
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  padding: 0.25rem;
  border: none;
  border-radius: 0.45rem;
  background: var(--sk-flap);
  box-shadow:
    inset 0 0 0 1px rgba(255, 225, 205, 0.12),
    0 12px 28px rgba(0, 0, 0, 0.55);
}

.probe-action {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.55rem;
  border: none;
  border-radius: 0.35rem;
  background: transparent;
  color: var(--sk-flap-ink);
  font-family: var(--l-text);
  font-size: 0.8rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 0.14s ease,
    color 0.14s ease;
}

.probe-action:hover {
  background: var(--sk-flap-deep);
}

.probe-action.is-quote {
  color: var(--sk-flap-muted);
  padding: 0.3rem 0.45rem;
}

.lesson-actions {
  margin-top: 3rem;
  padding-top: 2rem;
  border-top: 1px solid var(--l-line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 2rem;
}

.lesson-done {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  font-size: 1rem;
}
</style>
