<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import AddToCalendarMenu from '../../components/learn/AddToCalendarMenu.vue';
import { useAuth } from '../../composables/useAuth';
import {
  downloadIcsFile,
  generateIcsCalendar,
  sessionToCalendarEvent,
} from '../../services/calendarExport';
import { EnrollmentService, SessionService, toMillis } from '../../services/learn';
import type { LiveSession } from '../../services/types';

const { user } = useAuth();

const loading = ref(true);
const sessions = ref<LiveSession[]>([]);
const error = ref<string | null>(null);

const upcoming = computed(() =>
  sessions.value
    .filter((s) => toMillis(s.startsAt) >= Date.now())
    .sort((a, b) => toMillis(a.startsAt) - toMillis(b.startsAt)),
);
const past = computed(() =>
  sessions.value
    .filter((s) => toMillis(s.startsAt) < Date.now())
    .sort((a, b) => toMillis(b.startsAt) - toMillis(a.startsAt)),
);

async function load() {
  if (!user.value) return;
  loading.value = true;
  try {
    const enrollments = await EnrollmentService.getActiveForStudent(user.value.uid);
    if (enrollments.length === 0) {
      error.value = 'You are not enrolled in any active course.';
      return;
    }
    sessions.value = await SessionService.listForCohort(enrollments[0].cohortId);
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load sessions.';
  } finally {
    loading.value = false;
  }
}

function fmt(s: LiveSession) {
  return new Date(toMillis(s.startsAt)).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function exportAllUpcoming() {
  if (upcoming.value.length === 0) return;
  const events = upcoming.value.map((s) => sessionToCalendarEvent(s));
  const ics = generateIcsCalendar(events, 'STAIJA Cohort Upcoming Sessions');
  downloadIcsFile('staija-upcoming-sessions.ics', ics);
}

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
</script>

<template>
  <div class="sessions-desk">
    <header class="sessions-head">
      <RouterLink to="/learn" class="lms-back">
        <Icon icon="lucide:arrow-left" width="15" /> Back to course
      </RouterLink>
      <h1 class="lms-display">Live sessions</h1>
      <p class="lms-lede">
        Mentor-led sessions for your cohort. Open any session to RSVP and get the meeting link.
      </p>
    </header>

    <div v-if="loading" class="sessions-state" role="status">
      <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
      <span class="lms-meta">Loading sessions…</span>
    </div>

    <div v-else-if="error" class="sessions-state lms-error" role="alert">
      <Icon icon="lucide:alert-circle" width="18" />
      <span>{{ error }}</span>
    </div>

    <template v-else>
      <section class="lms-panel">
        <div class="sessions-section-head">
          <h2 class="lms-title">Upcoming</h2>
          <button
            v-if="upcoming.length > 0"
            type="button"
            class="lms-thread sessions-export"
            @click="exportAllUpcoming"
          >
            <Icon icon="lucide:calendar-arrow-down" width="14" />
            Export all (.ics)
          </button>
        </div>

        <p v-if="upcoming.length === 0" class="lms-meta sessions-empty">No upcoming sessions.</p>
        <ul v-else class="lms-rows">
          <li v-for="s in upcoming" :key="s.id" class="session-li">
            <RouterLink :to="{ name: 'learn-session', params: { id: s.id } }" class="lms-row">
              <Icon icon="lucide:video" width="17" class="session-icon" />
              <div class="session-copy">
                <span class="lms-row-title">{{ s.title }}</span>
                <span class="lms-meta">{{ fmt(s) }}</span>
              </div>
              <span class="lms-meta">Open</span>
            </RouterLink>
            <div class="session-cal">
              <AddToCalendarMenu :session="s" size="sm" variant="outline" label="Sync" />
            </div>
          </li>
        </ul>
      </section>

      <section v-if="past.length > 0" class="lms-panel">
        <h2 class="lms-title">Past</h2>
        <ul class="lms-rows">
          <li v-for="s in past" :key="s.id">
            <RouterLink :to="{ name: 'learn-session', params: { id: s.id } }" class="lms-row">
              <Icon icon="lucide:history" width="17" />
              <div class="session-copy">
                <span class="lms-row-title">{{ s.title }}</span>
                <span class="lms-meta">{{ fmt(s) }}</span>
              </div>
              <Icon icon="lucide:arrow-right" width="15" />
            </RouterLink>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.sessions-desk {
  max-width: 52rem;
  margin: 0 auto;
}
.sessions-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}
.sessions-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.sessions-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}
.sessions-export {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--l-accent-text);
  padding-bottom: 2px;
}
.sessions-empty {
  margin-top: 1rem;
}
.session-li {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.session-li > .lms-row {
  flex: 1;
}
.session-icon {
  color: var(--l-accent-text);
}
.session-copy {
  display: grid;
  gap: 0.25rem;
}
.session-cal {
  flex-shrink: 0;
}
</style>
