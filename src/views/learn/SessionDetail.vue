<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import AddToCalendarMenu from '../../components/learn/AddToCalendarMenu.vue';
import { useAuth } from '../../composables/useAuth';
import { usePermissions } from '../../composables/usePermissions';
import { SessionService, rsvpSession, toMillis, type TimestampLike } from '../../services/learn';
import type { LiveSession, SessionRsvp } from '../../services/types';

const route = useRoute();
const { user } = useAuth();
const { isMentor } = usePermissions();

const loading = ref(true);
const session = ref<LiveSession | null>(null);
const myRsvp = ref<SessionRsvp | null>(null);
const updating = ref(false);
const error = ref<string | null>(null);

const isJoinable = computed(() => {
  if (!session.value) return false;
  const start = toMillis(session.value.startsAt);
  const end = toMillis(session.value.endsAt);
  const now = Date.now();
  // 15 min before start through end of session
  return now >= start - 15 * 60 * 1000 && now <= end;
});

const isPast = computed(() => session.value && toMillis(session.value.endsAt) < Date.now());

async function load() {
  if (!user.value) return;
  loading.value = true;
  try {
    const id = route.params.id as string;
    const [s, r] = await Promise.all([
      SessionService.getSession(id),
      SessionService.getRsvp(id, user.value.uid),
    ]);
    session.value = s;
    myRsvp.value = r;
    if (!s) error.value = 'Session not found.';
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load session.';
  } finally {
    loading.value = false;
  }
}

async function setRsvp(value: 'yes' | 'no' | 'maybe') {
  if (!session.value || updating.value) return;
  updating.value = true;
  error.value = null;
  try {
    await rsvpSession({ sessionId: session.value.id ?? '', rsvped: value });
    myRsvp.value = await SessionService.getRsvp(session.value.id ?? '', user.value!.uid);
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'RSVP failed.';
  } finally {
    updating.value = false;
  }
}

function fmtFull(ts: TimestampLike) {
  return new Date(toMillis(ts)).toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
</script>

<template>
  <article class="session-desk">
    <header class="session-head">
      <RouterLink :to="isMentor ? '/mentor' : { name: 'learn-sessions' }" class="lms-back">
        <Icon icon="lucide:arrow-left" width="15" />
        {{ isMentor ? 'Mentor portal' : 'All sessions' }}
      </RouterLink>

      <div class="session-head-row">
        <div>
          <template v-if="session">
            <h1 class="lms-display">{{ session.title }}</h1>
            <p class="lms-meta session-meta">
              {{ isPast ? 'Past session' : 'Live session' }} | {{ fmtFull(session.startsAt) }} |
              {{ session.meetingProvider }}
            </p>
          </template>
          <h1 v-else-if="loading" class="lms-display">Loading session…</h1>
          <h1 v-else class="lms-display">Session unavailable</h1>
        </div>
        <div v-if="session && !isPast">
          <AddToCalendarMenu :session="session" />
        </div>
      </div>
    </header>

    <div v-if="loading" class="session-state" role="status">
      <Icon icon="lucide:loader-2" width="22" class="animate-spin" />
      <span class="lms-meta">Loading session…</span>
    </div>

    <div v-else-if="error && !session" class="session-state lms-error" role="alert">
      <Icon icon="lucide:alert-circle" width="18" />
      <span>{{ error }}</span>
    </div>

    <template v-else-if="session">
      <section v-if="session.description" class="lms-panel">
        <h2 class="lms-title">Agenda</h2>
        <p class="lms-prose session-agenda">{{ session.description }}</p>
      </section>

      <section v-if="!isMentor" class="lms-panel">
        <div class="rsvp-row">
          <div>
            <h2 class="lms-title">Will you attend?</h2>
            <p v-if="myRsvp" class="lms-meta rsvp-status">
              Your RSVP: <strong class="capitalize">{{ myRsvp.rsvped }}</strong>
            </p>
          </div>
          <div class="lms-tabs rsvp-tabs" role="group" aria-label="Session RSVP">
            <button
              v-for="option in ['yes', 'maybe', 'no'] as const"
              :key="option"
              type="button"
              class="lms-tab capitalize"
              :aria-pressed="myRsvp?.rsvped === option"
              :disabled="updating || !!isPast"
              @click="setRsvp(option)"
            >
              {{ option }}
            </button>
          </div>
        </div>

        <div
          v-if="myRsvp && (myRsvp.rsvped === 'yes' || myRsvp.rsvped === 'maybe') && !isPast"
          class="rsvp-cal"
        >
          <span class="lms-meta">RSVP confirmed. Sync this session to your calendar.</span>
          <AddToCalendarMenu :session="session" size="sm" variant="ghost" label="Add to calendar" />
        </div>

        <div v-if="isJoinable && session.meetingUrl" class="session-join">
          <a
            :href="session.meetingUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="lms-action"
          >
            Join session
          </a>
          <p class="lms-meta">Opens {{ session.meetingProvider }} in a new tab.</p>
        </div>
        <p v-else-if="!isPast" class="lms-meta session-note">
          The join link will appear here 15 minutes before the session starts.
        </p>
        <p v-else class="lms-meta session-note">
          <a
            v-if="session.recordingUrl"
            :href="session.recordingUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="lms-thread"
          >
            Watch recording
          </a>
          <span v-else>This session has ended.</span>
        </p>

        <p v-if="error" class="lms-error session-note" role="alert">{{ error }}</p>
      </section>
    </template>
  </article>
</template>

<style scoped>
.session-desk {
  max-width: 48rem;
  margin: 0 auto;
}
.session-head {
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--l-line);
}
.session-head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.25rem;
}
.session-meta {
  margin-top: 1rem;
}
.session-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.session-agenda {
  margin-top: 1rem;
  white-space: pre-line;
}
.rsvp-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem 2rem;
}
.rsvp-status {
  margin-top: 0.45rem;
}
.rsvp-tabs {
  margin-top: 0;
}
.rsvp-cal {
  margin-top: 1.5rem;
  padding: 0.9rem 1.15rem;
  border: 1px solid var(--l-line);
  border-radius: 0.85rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.session-join {
  margin-top: 1.75rem;
  display: grid;
  gap: 0.35rem;
}
.session-note {
  margin-top: 1.5rem;
}
</style>
