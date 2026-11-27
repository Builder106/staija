<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { getEvents, type EventItem } from '../services/content';

// Talks and events, at the margin of the field: the gatherings that reach
// in from outside. Each event is one row with its own page.
const tab = ref<'upcoming' | 'past'>('upcoming');
const loading = ref(true);
const error = ref<string | null>(null);
const displayed = ref<EventItem[]>([]);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    displayed.value = await getEvents({ upcoming: tab.value === 'upcoming' });
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load events';
    displayed.value = [];
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(tab, load);

function when(e: EventItem) {
  return new Date(e.datetime).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: e.timezone,
  });
}
</script>

<template>
  <div class="events">
    <h1 class="field-display">Talks and events</h1>
    <p class="field-lede">
      STAIJA Talks are open to everyone, not just scholars. Around 200 people have joined one so
      far.
    </p>

    <div class="tabs" role="group" aria-label="Which events">
      <button
        type="button"
        class="tab"
        :aria-pressed="tab === 'upcoming'"
        @click="tab = 'upcoming'"
      >
        Coming up
      </button>
      <button type="button" class="tab" :aria-pressed="tab === 'past'" @click="tab = 'past'">
        Past
      </button>
    </div>

    <p v-if="loading" class="field-meta" role="status">Loading events.</p>
    <p v-else-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-else-if="!displayed.length" class="field-body">
      <template v-if="tab === 'upcoming'">
        Nothing is scheduled right now.
        <RouterLink to="/stay-connected">Stay connected</RouterLink> to hear about the next Talk.
      </template>
      <template v-else>No past events are listed yet.</template>
    </p>
    <ul v-else class="field-rows">
      <li v-for="e in displayed" :key="e.slug">
        <RouterLink :to="`/events/${e.slug}`" class="field-row">
          <span class="field-meta">{{ when(e) }} | {{ e.isVirtual ? 'Online' : e.location }}</span>
          <span class="field-row-title">{{ e.title }}</span>
          <span v-if="e.dek" class="dek">{{ e.dek }}</span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | Talks and events */
.events {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.tabs {
  display: flex;
  gap: 0.5rem;
  margin: 2rem 0 0.5rem;
}
.tab {
  min-height: 2.5rem;
  padding: 0.4rem 0.9rem;
  border: 1.5px solid var(--f-line);
  background: transparent;
  color: var(--f-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.3s var(--f-ease);
}
.tab:hover {
  border-color: var(--f-ink);
}
.tab[aria-pressed='true'] {
  background: var(--f-ink);
  border-color: var(--f-ink);
  color: var(--f-ground);
}
.field-row .field-meta {
  margin: 0;
}
.dek {
  color: var(--f-muted);
}
</style>
