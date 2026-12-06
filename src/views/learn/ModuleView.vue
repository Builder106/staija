<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiCard from '../../components/ui/UiCard.vue';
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
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container>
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
        <template v-if="module">
          <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
            {{ module.title }}
          </h1>
          <p class="font-mono text-xs text-ink/60 tabular-nums">
            Module | {{ lessons.length }} {{ lessons.length === 1 ? 'lesson' : 'lessons' }}
          </p>
          <Body v-if="module.summary" class="text-ink/75 max-w-2xl mt-3">{{ module.summary }}</Body>
        </template>
        <h1
          v-else-if="loading"
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Loading module…
        </h1>
        <h1
          v-else
          class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
        >
          Module unavailable
        </h1>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="flex flex-col gap-8">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="module">
          <div>
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Lessons</h2>
            <UiCard class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li v-for="lesson in lessons" :key="lesson.slug">
                  <RouterLink
                    :to="{
                      name: 'learn-lesson',
                      params: { slug: lesson.slug },
                      query: route.query.course ? { course: route.query.course } : undefined,
                    }"
                    class="flex items-center gap-3 px-5 py-4 hover:bg-ink/[0.03] transition-colors focus-ring-brand"
                  >
                    <Icon icon="lucide:play-circle" width="18" class="text-ink/50 shrink-0" />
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
                <li v-if="lessons.length === 0" class="px-5 py-4 text-sm text-ink/60">
                  No lessons in this module.
                </li>
              </ul>
            </UiCard>
          </div>

          <div v-if="assignments.length > 0">
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Assignments</h2>
            <UiCard class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li v-for="a in assignments" :key="a.slug">
                  <RouterLink
                    :to="{
                      name: 'learn-assignment',
                      params: { slug: a.slug },
                      query: route.query.course ? { course: route.query.course } : undefined,
                    }"
                    class="flex items-center gap-3 px-5 py-4 hover:bg-ink/[0.03] transition-colors focus-ring-brand"
                  >
                    <Icon icon="lucide:file-edit" width="18" class="text-ink/50 shrink-0" />
                    <div class="flex-1 min-w-0">
                      <div class="text-sm font-medium text-ink truncate">{{ a.title }}</div>
                      <div class="font-mono text-xs text-ink/60 mt-0.5">
                        {{ a.submissionType.replace(/_/g, ' ') }}
                      </div>
                    </div>
                    <Icon icon="lucide:chevron-right" width="16" class="text-ink/35 shrink-0" />
                  </RouterLink>
                </li>
              </ul>
            </UiCard>
          </div>
        </template>
      </Container>
    </Section>
  </div>
</template>
