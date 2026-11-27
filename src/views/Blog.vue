<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { getBlogPosts, type BlogPost, type BlogProgram, type BlogTopic } from '../services/content';

// Stories, at the margin of the field. Each story is one row with its own
// page; filters and search narrow the rows.
type Filter = { label: string; program?: BlogProgram | 'all'; topic?: BlogTopic | 'all' };
const filters: Filter[] = [
  { label: 'All', program: 'all', topic: 'all' },
  { label: 'StepUp', program: 'stepup' },
  { label: 'Dynamerge', program: 'dynamerge' },
  { label: 'Research', topic: 'research' },
  { label: 'Stories', topic: 'stories' },
  { label: 'News', topic: 'news' },
];

const active = ref<Filter>(filters[0]);
const search = ref('');
const page = ref(1);
const PAGE_SIZE = 10;
const items = ref<BlogPost[]>([]);
const total = ref(0);
const loading = ref(true);
const error = ref<string | null>(null);
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

function meta(p: BlogPost): string {
  // publishDate is a date-only string, parsed as UTC midnight; format in
  // UTC so viewers west of Greenwich don't see the previous day.
  const date = new Date(p.publishedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const program = p.program === 'stepup' ? 'StepUp' : p.program === 'dynamerge' ? 'Dynamerge' : '';
  return [program, p.author, date].filter(Boolean).join(' | ');
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const res = await getBlogPosts({
      program: active.value.program,
      topic: active.value.topic,
      search: search.value.trim() || undefined,
      limit: PAGE_SIZE,
      skip: (page.value - 1) * PAGE_SIZE,
    });
    items.value = res.items;
    total.value = res.total;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load stories';
  } finally {
    loading.value = false;
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
watch(search, () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    page.value = 1;
    load();
  }, 250);
});
watch(active, () => {
  page.value = 1;
  load();
});
watch(page, load);
onMounted(load);
</script>

<template>
  <div class="stories">
    <h1 class="field-display">Stories</h1>
    <p class="field-lede">Written by and about the students, mentors and teams on the map.</p>

    <div class="filters" role="group" aria-label="Filter stories">
      <button
        v-for="f in filters"
        :key="f.label"
        type="button"
        class="tab"
        :aria-pressed="active.label === f.label"
        @click="active = f"
      >
        {{ f.label }}
      </button>
    </div>
    <label class="field-label search">
      Search stories
      <input v-model="search" class="field-input" type="search" />
    </label>

    <p v-if="loading" class="field-meta" role="status">Loading stories.</p>
    <p v-else-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-else-if="!items.length" class="field-body">No stories match yet.</p>
    <ul v-else class="field-rows">
      <li v-for="p in items" :key="p.slug">
        <RouterLink :to="`/blog/${p.slug}`" class="field-row">
          <span class="field-meta">{{ meta(p) }}</span>
          <span class="field-row-title">{{ p.title }}</span>
          <span v-if="p.dek" class="dek">{{ p.dek }}</span>
        </RouterLink>
      </li>
    </ul>

    <nav v-if="totalPages > 1" class="pages" aria-label="Story pages">
      <button type="button" class="tab" :disabled="page <= 1" @click="page--">Newer</button>
      <span class="field-meta field-num">Page {{ page }} of {{ totalPages }}</span>
      <button type="button" class="tab" :disabled="page >= totalPages" @click="page++">
        Older
      </button>
    </nav>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | Stories */
.stories {
  padding-top: clamp(2rem, 1rem + 5vh, 5rem);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 2rem 0 1rem;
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
.tab:hover:not(:disabled) {
  border-color: var(--f-ink);
}
.tab[aria-pressed='true'] {
  background: var(--f-ink);
  border-color: var(--f-ink);
  color: var(--f-ground);
}
.tab:disabled {
  opacity: 0.45;
  cursor: default;
}
.search {
  max-width: 24rem;
  margin-bottom: 0.5rem;
}
.field-row .field-meta {
  margin: 0;
}
.dek {
  color: var(--f-muted);
}
.pages {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 1.5rem;
}
.pages .field-meta {
  margin: 0;
}
</style>
