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

    <div class="thread-tabs" role="group" aria-label="Which events">
      <button
        type="button"
        class="thread-tab"
        :aria-pressed="tab === 'upcoming'"
        @click="tab = 'upcoming'"
      >
        Coming up
      </button>
      <button type="button" class="thread-tab" :aria-pressed="tab === 'past'" @click="tab = 'past'">
        Past
      </button>
    </div>

    <p v-if="loading" class="field-meta" role="status">Loading events.</p>
    <p v-else-if="error" class="field-error" role="alert">{{ error }}</p>
    <div v-else-if="!displayed.length" class="empty">
      <p class="field-body">
        <template v-if="tab === 'upcoming'">
          Nothing is scheduled right now. Leave your email and we will write before the next Talk.
        </template>
        <template v-else>No past events are listed yet.</template>
      </p>
      <p class="empty-act">
        <RouterLink v-if="tab === 'upcoming'" to="/stay-connected" class="field-action">
          Stay connected
        </RouterLink>
        <button
          v-if="tab === 'upcoming'"
          type="button"
          class="thread-link link-button"
          @click="tab = 'past'"
        >
          See past talks
        </button>
        <RouterLink v-else to="/programs/dynamerge" class="field-action">
          See Dynamerge
        </RouterLink>
      </p>
    </div>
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
.empty {
  margin-top: 1.5rem;
}
.empty-act {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin: 1.5rem 0 0;
}
.field-row .field-meta {
  margin: 0;
}
.dek {
  color: var(--f-muted);
}
</style>
