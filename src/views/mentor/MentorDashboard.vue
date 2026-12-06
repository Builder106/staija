<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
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
  <div class="mentor-desk">
    <header class="mentor-head">
      <div>
        <h1 class="lms-display">Hi, {{ firstName }}.</h1>
        <p class="lms-lede">
          Select a student to see their progress, tutor whiteboard sessions, and submissions.
        </p>
        <p class="lms-meta mentor-meta">
          Mentor portal | {{ assignments.length }}
          {{ assignments.length === 1 ? 'student' : 'students'
          }}<template v-if="totalUngraded > 0">
            | {{ totalUngraded }} ungraded submission{{ totalUngraded === 1 ? '' : 's' }}</template
          >
        </p>
      </div>
      <RouterLink to="/learn/mentor/schedule" class="lms-action is-quiet">
        Schedule live session
      </RouterLink>
    </header>

    <div v-if="loading" class="mentor-state" role="status">
      <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
      <span class="lms-meta">Loading your students…</span>
    </div>

    <div v-else-if="error" class="mentor-state-col" role="alert">
      <p class="lms-error">{{ error }}</p>
      <button type="button" class="lms-action is-quiet" @click="loadData">Try again</button>
    </div>

    <section v-else-if="assignments.length === 0" class="lms-panel">
      <h2 class="lms-title">No students yet</h2>
      <p class="lms-prose mentor-empty">
        You don't have any active assignments. Mentor pairings are set up by STAIJA staff once a
        cohort is selected, and your students will appear here when assigned.
      </p>
      <p class="lms-meta mentor-contact">
        Think this is wrong? Email
        <a href="mailto:contact@staija.org" class="lms-thread">contact@staija.org</a>.
      </p>
    </section>

    <ul v-else class="lms-rows mentor-rows">
      <li v-for="a in assignments" :key="a.id ?? `${a.mentorId}-${a.studentId}`">
        <RouterLink
          :to="{
            name: 'learn-mentor-student',
            params: { studentId: a.studentId },
            query: { program: a.program },
          }"
          class="lms-row"
        >
          <span
            class="mentor-dot"
            :class="a.program === 'dynamerge' ? 'is-dyn' : 'is-stepup'"
            aria-hidden="true"
          />
          <div class="mentor-copy">
            <span class="lms-row-title">{{ studentLabel(a) }}</span>
            <span class="lms-meta">
              {{ programLabel(a.program)
              }}<template v-if="a.student?.email"> | {{ a.student.email }}</template>
            </span>
          </div>
          <span v-if="ungradedByStudent[a.studentId]" class="lms-meta mentor-ungraded">
            {{ ungradedByStudent[a.studentId] }} ungraded
          </span>
          <Icon v-else icon="lucide:arrow-right" width="16" />
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.mentor-desk {
  max-width: 56rem;
  margin: 0 auto;
}
.mentor-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5rem;
}
.mentor-meta {
  margin-top: 1rem;
}
.mentor-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.mentor-state-col {
  display: grid;
  gap: 1rem;
  justify-items: start;
  padding: 2.5rem 0;
}
.mentor-empty {
  margin-top: 0.75rem;
}
.mentor-contact {
  margin-top: 1rem;
}
.mentor-rows {
  margin-top: 2rem;
}
.mentor-dot {
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 999px;
  flex-shrink: 0;
}
.mentor-dot.is-stepup {
  background: var(--l-stepup);
}
.mentor-dot.is-dyn {
  background: var(--l-dyn);
}
.mentor-copy {
  display: grid;
  gap: 0.25rem;
}
.mentor-ungraded {
  color: var(--l-stepup);
  font-weight: 600;
}
</style>
