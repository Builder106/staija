<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { CourseService } from '../../services/learn';
import type { CmsAssignmentSpec, CmsLesson, CmsModule } from '../../services/types';

const route = useRoute();

const loading = ref(true);
const error = ref<string | null>(null);
const module = ref<CmsModule | null>(null);
const lessons = ref<CmsLesson[]>([]);
const assignments = ref<CmsAssignmentSpec[]>([]);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const slug = route.params.slug as string;
    const m = await CourseService.getModuleBySlug(slug);
    module.value = m;
    if (!m) {
      error.value = `Module "${slug}" not found.`;
      return;
    }
    lessons.value = await CourseService.getLessonsForModule(m);
    assignments.value = await CourseService.getAssignmentsForModule(m);
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load module.';
  } finally {
    loading.value = false;
  }
}

watch(
  () => route.params.slug,
  () => void load(),
);

onMounted(load);
</script>

<template>
  <div class="module-desk">
    <header class="module-head">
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
      <template v-if="module">
        <h1 class="lms-display">{{ module.title }}</h1>
        <p v-if="module.summary" class="lms-lede">{{ module.summary }}</p>
        <p class="lms-meta module-meta">
          Module | {{ lessons.length }} {{ lessons.length === 1 ? 'lesson' : 'lessons' }}
        </p>
      </template>
      <h1 v-else-if="loading" class="lms-display">Loading module…</h1>
      <h1 v-else class="lms-display">Module unavailable</h1>
    </header>

    <div v-if="loading" class="module-state" role="status">
      <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
      <span class="lms-meta">Loading module…</span>
    </div>

    <div v-else-if="error" class="module-state lms-error" role="alert">
      <Icon icon="lucide:alert-circle" width="18" />
      <span>{{ error }}</span>
    </div>

    <template v-else-if="module">
      <section class="lms-panel">
        <h2 class="lms-title">Lessons</h2>
        <ul class="lms-rows">
          <li v-for="lesson in lessons" :key="lesson.slug">
            <RouterLink
              :to="{
                name: 'learn-lesson',
                params: { slug: lesson.slug },
                query: route.query.course ? { course: route.query.course } : undefined,
              }"
              class="lms-row"
            >
              <Icon icon="lucide:play-circle" width="17" />
              <span class="lms-row-title">{{ lesson.title }}</span>
              <span v-if="lesson.estimatedMinutes" class="lms-meta">
                {{ lesson.estimatedMinutes }} min
              </span>
            </RouterLink>
          </li>
          <li v-if="lessons.length === 0" class="empty-row lms-meta">
            No lessons in this module.
          </li>
        </ul>
      </section>

      <section v-if="assignments.length > 0" class="lms-panel">
        <h2 class="lms-title">Assignments</h2>
        <ul class="lms-rows">
          <li v-for="a in assignments" :key="a.slug">
            <RouterLink
              :to="{
                name: 'learn-assignment',
                params: { slug: a.slug },
                query: route.query.course ? { course: route.query.course } : undefined,
              }"
              class="lms-row"
            >
              <Icon icon="lucide:file-edit" width="17" />
              <span class="lms-row-title">{{ a.title }}</span>
              <span class="lms-meta">{{ a.submissionType.replace(/_/g, ' ') }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.module-desk {
  max-width: 52rem;
  margin: 0 auto;
}
.module-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}
.module-meta {
  margin-top: 1rem;
}
.module-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.empty-row {
  padding: 1.25rem 0;
}
</style>
