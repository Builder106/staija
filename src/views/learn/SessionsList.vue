<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import AddToCalendarMenu from '../../components/learn/AddToCalendarMenu.vue';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiCard from '../../components/ui/UiCard.vue';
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
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container>
        <RouterLink
          to="/learn"
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Back to course
        </RouterLink>
        <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
          Live sessions
        </h1>
        <Body class="text-ink/75 max-w-2xl">
          Mentor-led sessions for your cohort. Open any session to RSVP and get the meeting link.
        </Body>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="flex flex-col gap-8">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error" class="p-6 bg-surface" role="alert">
          <Body class="text-ink/75 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else>
          <div>
            <div class="flex items-center justify-between mb-3 gap-4">
              <h2 class="font-display text-lg font-semibold text-ink">Upcoming</h2>
              <button
                v-if="upcoming.length > 0"
                type="button"
                class="text-xs text-brand-violet hover:underline inline-flex items-center gap-1.5 font-medium focus-ring-brand"
                @click="exportAllUpcoming"
              >
                <Icon icon="lucide:calendar-arrow-down" width="13" />
                Export all (.ics)
              </button>
            </div>
            <UiCard v-if="upcoming.length === 0" class="p-6 bg-surface">
              <Body class="text-ink/60 text-sm">No upcoming sessions.</Body>
            </UiCard>
            <UiCard v-else class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li
                  v-for="s in upcoming"
                  :key="s.id"
                  class="flex items-center justify-between px-5 py-4 hover:bg-ink/[0.03] gap-3 transition-colors"
                >
                  <RouterLink
                    :to="{ name: 'learn-session', params: { id: s.id } }"
                    class="flex items-center gap-3 flex-1 min-w-0 focus-ring-brand"
                  >
                    <Icon icon="lucide:video" width="18" class="text-brand-violet shrink-0" />
                    <div class="flex-1 min-w-0">
                      <div class="font-medium text-ink truncate">{{ s.title }}</div>
                      <div class="font-mono text-xs text-ink/60 tabular-nums mt-0.5">
                        {{ fmt(s) }}
                      </div>
                    </div>
                  </RouterLink>
                  <div class="flex items-center gap-2 shrink-0">
                    <AddToCalendarMenu :session="s" size="sm" variant="outline" label="Sync" />
                    <RouterLink
                      :to="{ name: 'learn-session', params: { id: s.id } }"
                      class="text-ink/35 hover:text-ink/70 p-1.5 rounded-lg focus-ring-brand"
                      aria-label="View session details"
                    >
                      <Icon icon="lucide:chevron-right" width="16" />
                    </RouterLink>
                  </div>
                </li>
              </ul>
            </UiCard>
          </div>

          <div v-if="past.length > 0">
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Past</h2>
            <UiCard class="p-0 bg-surface overflow-hidden">
              <ul class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18]">
                <li v-for="s in past" :key="s.id">
                  <RouterLink
                    :to="{ name: 'learn-session', params: { id: s.id } }"
                    class="flex items-center gap-3 px-5 py-4 hover:bg-ink/[0.03] text-ink/70 transition-colors focus-ring-brand"
                  >
                    <Icon icon="lucide:history" width="18" class="text-ink/45 shrink-0" />
                    <div class="flex-1 min-w-0">
                      <div class="font-medium text-ink truncate">{{ s.title }}</div>
                      <div class="font-mono text-xs text-ink/60 tabular-nums mt-0.5">
                        {{ fmt(s) }}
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
