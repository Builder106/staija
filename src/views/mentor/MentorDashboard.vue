<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiButton from '../../components/ui/UiButton.vue';
import UiCard from '../../components/ui/UiCard.vue';
import { useAuth } from '../../composables/useAuth';
import { AuthService, MentorService, type AssignedStudent } from '../../services/firebase';
import { SubmissionService } from '../../services/learn';

const { displayName, user } = useAuth();

const assignments = ref<AssignedStudent[]>([]);
const ungradedByStudent = ref<Record<string, number>>({});
const loading = ref(true);
const error = ref('');

let queueUnsub: (() => void) | null = null;

const firstName = computed(() => {
  const name = displayName.value ?? '';
  return name.split(/[\s@]/)[0] || 'there';
});

const totalUngraded = computed(() =>
  Object.values(ungradedByStudent.value).reduce((a, b) => a + b, 0),
);

async function loadData() {
  loading.value = true;
  error.value = '';
  if (queueUnsub) {
    queueUnsub();
    queueUnsub = null;
  }
  try {
    const currentUser = AuthService.getCurrentUser();
    if (!currentUser) return;
    assignments.value = await MentorService.getAssignedStudents(currentUser.uid);

    // Live-counting ungraded submissions for the summary. Snapshot updates
    // whenever a student submits or this mentor grades, so the count is
    // current without needing to refresh.
    queueUnsub = SubmissionService.subscribeMentorQueue(currentUser.uid, (subs) => {
      const tally: Record<string, number> = {};
      for (const s of subs) {
        tally[s.studentId] = (tally[s.studentId] ?? 0) + 1;
      }
      ungradedByStudent.value = tally;
    });
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load your assigned students.';
  } finally {
    loading.value = false;
  }
}

onUnmounted(() => {
  if (queueUnsub) queueUnsub();
});

function programLabel(p: AssignedStudent['program']) {
  return p === 'stepup_scholars' ? 'StepUp Scholars' : 'Dynamerge';
}

function studentLabel(a: AssignedStudent): string {
  return a.student?.displayName || a.student?.email || 'Student';
}

onMounted(loadData);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void loadData();
});
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1
              class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
            >
              Hi, {{ firstName }}.
            </h1>
            <Body class="text-ink/75 max-w-xl">
              Select a student to see their progress, tutor whiteboard sessions, and submissions.
            </Body>
            <p class="font-mono text-xs text-ink/60 tabular-nums mt-3">
              Mentor portal | {{ assignments.length }}
              {{ assignments.length === 1 ? 'student' : 'students'
              }}<template v-if="totalUngraded > 0">
                | {{ totalUngraded }} ungraded submission{{
                  totalUngraded === 1 ? '' : 's'
                }}</template
              >
            </p>
          </div>
          <UiButton variant="secondary" :to="'/learn/mentor/schedule'" class="shrink-0">
            <Icon icon="lucide:calendar-plus" width="14" />
            Schedule live session
          </UiButton>
        </div>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container>
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
          <Body class="text-ink/60 text-sm mt-2">Loading your students…</Body>
        </UiCard>

        <UiCard
          v-else-if="error"
          class="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 dark:border-rose-800/50 dark:bg-rose-950/35 p-6 max-w-2xl"
          role="alert"
        >
          <div class="flex items-center gap-3 text-rose-700 dark:text-rose-300">
            <Icon icon="lucide:alert-circle" width="20" class="shrink-0" />
            <span class="font-semibold">Couldn't load your students.</span>
          </div>
          <p class="text-sm text-ink/75 m-0">{{ error }}</p>
          <button
            type="button"
            class="self-start text-sm font-semibold text-brand-violet hover:underline focus-ring-brand"
            @click="loadData"
          >
            Try again
          </button>
        </UiCard>

        <UiCard v-else-if="assignments.length === 0" class="p-8 bg-surface max-w-2xl">
          <h2 class="font-display text-lg font-semibold text-ink mb-2">No students yet</h2>
          <Body class="text-ink/75 mb-4 text-sm">
            You don't have any active assignments. Mentor pairings are set up by STAIJA staff once a
            cohort is selected, and your students will appear here when assigned.
          </Body>
          <p class="text-sm text-ink/60 m-0">
            Think this is wrong? Email
            <a
              href="mailto:contact@staija.org"
              class="text-brand-violet hover:underline focus-ring-brand"
            >
              contact@staija.org
            </a>
            and we'll sort it out.
          </p>
        </UiCard>

        <div v-else class="flex flex-col gap-3">
          <RouterLink
            v-for="a in assignments"
            :key="a.id ?? `${a.mentorId}-${a.studentId}`"
            :to="{
              name: 'learn-mentor-student',
              params: { studentId: a.studentId },
              query: { program: a.program },
            }"
            class="block group focus-ring-brand rounded-2xl"
          >
            <UiCard hoverable class="p-6 bg-surface flex items-center justify-between gap-6">
              <div class="flex-1 flex flex-col gap-1 min-w-0">
                <div class="flex items-baseline justify-between gap-3 flex-wrap">
                  <h2 class="font-display text-xl font-semibold text-ink m-0 truncate">
                    {{ studentLabel(a) }}
                  </h2>
                  <span
                    v-if="ungradedByStudent[a.studentId]"
                    class="font-mono text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums shrink-0"
                  >
                    {{ ungradedByStudent[a.studentId] }} ungraded
                  </span>
                </div>
                <p class="font-mono text-xs text-ink/60 m-0">
                  {{ programLabel(a.program)
                  }}<template v-if="a.student?.email"> | {{ a.student.email }}</template>
                </p>
              </div>
              <div class="flex items-center gap-2 text-sm font-semibold text-brand-violet shrink-0">
                <span class="hidden sm:inline">View student</span>
                <Icon
                  icon="lucide:arrow-right"
                  width="18"
                  class="transition-transform group-hover:translate-x-1"
                />
              </div>
            </UiCard>
          </RouterLink>
        </div>
      </Container>
    </Section>
  </div>
</template>
