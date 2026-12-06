<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import AddToCalendarMenu from '../../components/learn/AddToCalendarMenu.vue';
import Body from '../../components/ui/Body.vue';
import Container from '../../components/ui/Container.vue';
import Section from '../../components/ui/Section.vue';
import UiCard from '../../components/ui/UiCard.vue';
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
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          :to="isMentor ? '/mentor' : { name: 'learn-sessions' }"
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" />
          {{ isMentor ? 'Mentor portal' : 'All sessions' }}
        </RouterLink>
        <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <template v-if="session">
              <h1
                class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
              >
                {{ session.title }}
              </h1>
              <p class="font-mono text-xs text-ink/60 tabular-nums">
                {{ isPast ? 'Past session' : 'Live session' }} | {{ fmtFull(session.startsAt) }} |
                {{ session.meetingProvider }}
              </p>
            </template>
            <h1
              v-else-if="loading"
              class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
            >
              Loading session…
            </h1>
            <h1
              v-else
              class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
            >
              Session unavailable
            </h1>
          </div>
          <div v-if="session && !isPast" class="sm:pt-1">
            <AddToCalendarMenu :session="session" />
          </div>
        </div>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-3xl flex flex-col gap-6">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <UiCard v-else-if="error && !session" class="p-6 bg-surface" role="alert">
          <Body class="text-rose-700 dark:text-rose-300 text-sm">{{ error }}</Body>
        </UiCard>

        <template v-else-if="session">
          <UiCard v-if="session.description" class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-lg font-semibold text-ink mb-3">Agenda</h2>
            <p class="text-sm text-ink/85 whitespace-pre-line leading-relaxed">
              {{ session.description }}
            </p>
          </UiCard>

          <UiCard v-if="!isMentor" class="p-6 md:p-8 bg-surface">
            <div class="flex flex-wrap items-start justify-between gap-4 mb-5">
              <div>
                <h2 class="font-display text-lg font-semibold text-ink mb-1">Will you attend?</h2>
                <p v-if="myRsvp" class="text-xs text-ink/65">
                  Your RSVP: <strong class="capitalize text-ink">{{ myRsvp.rsvped }}</strong>
                </p>
              </div>
              <div class="flex gap-2" role="group" aria-label="Session RSVP">
                <button
                  v-for="option in ['yes', 'maybe', 'no'] as const"
                  :key="option"
                  type="button"
                  :aria-pressed="myRsvp?.rsvped === option"
                  :disabled="updating || !!isPast"
                  class="px-3.5 py-2 min-h-10 rounded-xl text-xs font-semibold border hairline-ink transition-colors capitalize focus-ring-brand"
                  :class="
                    myRsvp?.rsvped === option
                      ? 'bg-brand-violet text-white border-brand-violet'
                      : 'bg-paper text-ink/75 hover:bg-ink/5 hover:text-ink'
                  "
                  @click="setRsvp(option)"
                >
                  {{ option }}
                </button>
              </div>
            </div>

            <div
              v-if="myRsvp && (myRsvp.rsvped === 'yes' || myRsvp.rsvped === 'maybe') && !isPast"
              class="mb-5 p-3.5 rounded-xl wash-ink-6 border hairline-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-ink/75"
            >
              <span>RSVP confirmed. Sync this session to your personal calendar.</span>
              <AddToCalendarMenu
                :session="session"
                size="sm"
                variant="ghost"
                label="Add to calendar"
              />
            </div>

            <div v-if="isJoinable && session.meetingUrl" class="flex flex-col gap-2">
              <a
                :href="session.meetingUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-11 rounded-xl bg-brand-violet text-white text-sm font-semibold hover:opacity-90 transition-opacity w-fit focus-ring-brand"
              >
                <Icon icon="lucide:video" width="14" />
                Join session
              </a>
              <p class="text-xs text-ink/55">Opens {{ session.meetingProvider }} in a new tab.</p>
            </div>
            <div v-else-if="!isPast" class="text-sm text-ink/65">
              The join link will appear here 15 minutes before the session starts.
            </div>
            <div v-else class="text-sm text-ink/65">
              <span v-if="session.recordingUrl">
                <a
                  :href="session.recordingUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-brand-violet underline focus-ring-brand"
                >
                  Watch recording
                </a>
              </span>
              <span v-else>This session has ended.</span>
            </div>

            <p v-if="error" class="text-sm text-rose-700 dark:text-rose-300 mt-3" role="alert">
              {{ error }}
            </p>
          </UiCard>
        </template>
      </Container>
    </Section>
  </div>
</template>
