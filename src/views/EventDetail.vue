<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import AddToCalendarMenu from '../components/learn/AddToCalendarMenu.vue';
import { type CalendarEventInput } from '../services/calendarExport';
import { getEvent, type EventItem } from '../services/content';

// One event, opened from the margin. There is no RSVP form: nothing would
// record it, so the page offers the calendar and a way to ask instead.
const route = useRoute();
const event = ref<EventItem | null>(null);
const loading = ref(true);
const notFound = ref(false);

const calendarEvent = computed<CalendarEventInput | null>(() => {
  if (!event.value) return null;
  const start = new Date(event.value.datetime);
  return {
    id: event.value.slug,
    title: event.value.title,
    description: event.value.dek,
    startsAt: start,
    endsAt: new Date(start.getTime() + 90 * 60 * 1000),
    location: event.value.location,
    url: typeof window !== 'undefined' ? window.location.href : undefined,
  };
});

const when = computed(() => {
  if (!event.value) return '';
  const d = new Date(event.value.datetime);
  const date = d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: event.value.timezone,
  });
  const time = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: event.value.timezone,
  });
  return `${date}, ${time} (${event.value.timezone.replace('_', ' ')})`;
});
const isPast = computed(() => !!event.value && new Date(event.value.datetime) < new Date());

async function load() {
  const slug = route.params.slug as string;
  loading.value = true;
  notFound.value = false;
  try {
    const result = await getEvent(slug);
    event.value = result;
    notFound.value = !result;
  } finally {
    loading.value = false;
  }
}
watch(() => route.params.slug, load);
onMounted(load);
</script>

<template>
  <div class="event">
    <p class="back">
      <RouterLink to="/events" class="thread-link">All talks and events</RouterLink>
    </p>

    <p v-if="loading" class="field-meta" role="status">Loading the event.</p>
    <template v-else-if="notFound || !event">
      <h1 class="field-display">That event isn't listed.</h1>
      <p class="field-body">
        It may have been renamed or removed. <RouterLink to="/events">See every event</RouterLink>.
      </p>
    </template>
    <article v-else>
      <p class="field-meta">
        {{ event.type }}<template v-if="isPast"> | already happened</template>
      </p>
      <h1 class="field-display">{{ event.title }}</h1>
      <p v-if="event.dek" class="field-lede">{{ event.dek }}</p>

      <dl class="facts">
        <div>
          <dt>When</dt>
          <dd class="field-num">{{ when }}</dd>
        </div>
        <div>
          <dt>Where</dt>
          <dd>{{ event.location }}</dd>
        </div>
        <div v-if="event.capacity">
          <dt>Places</dt>
          <dd class="field-num">{{ event.capacity }}</dd>
        </div>
      </dl>

      <div v-if="!isPast && calendarEvent" class="act">
        <AddToCalendarMenu :event="calendarEvent" size="sm" variant="outline" align="left" />
      </div>
      <p class="field-body">
        Questions about this event? Email
        <a href="mailto:contact@staija.org?subject=Event%20question">contact@staija.org</a>.
      </p>
    </article>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | one event */
.event {
  padding-top: clamp(1.5rem, 1rem + 4vh, 4rem);
}
.back {
  margin: 0 0 1.5rem;
  font-size: 0.9375rem;
}
.facts {
  display: grid;
  gap: 0.6rem;
  margin: 2rem 0 0;
  max-width: 34rem;
}
.facts div {
  display: grid;
  grid-template-columns: 5.5rem 1fr;
  gap: 0.75rem;
  padding-top: 0.6rem;
  border-top: 1px solid var(--f-line);
}
.facts dt {
  font-weight: 600;
  color: var(--f-muted);
}
.facts dd {
  margin: 0;
}
.act {
  margin: 1.75rem 0 0;
}
.act :deep(button[aria-haspopup='menu']) {
  border: 0;
  border-bottom: 2px solid var(--f-stepup);
  border-radius: 0;
  background: transparent;
  color: var(--f-ink);
  font-size: 1rem;
  font-weight: 600;
  padding: 0.5rem 0.25rem;
}
.act :deep(button[aria-haspopup='menu']:hover) {
  color: var(--f-stepup-text);
  background: transparent;
}
.act :deep([role='menu']) {
  background: #1c0e40;
  border: 1px solid var(--f-line);
  border-radius: 0;
  box-shadow: 0 18px 42px rgb(8 3 22 / 0.75);
}
.act :deep([role='menuitem']) {
  color: var(--f-ink);
}
.act :deep([role='menuitem']:hover) {
  background: rgba(255, 207, 74, 0.12);
  color: var(--f-stepup-text);
}
</style>
