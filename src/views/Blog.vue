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
    <p class="field-lede">Written by and about STAIJA's students and mentors.</p>

    <template v-if="items.length || search || active.label !== 'All'">
      <div class="thread-tabs" role="group" aria-label="Filter stories">
        <button
          v-for="f in filters"
          :key="f.label"
          type="button"
          class="thread-tab"
          :aria-pressed="active.label === f.label"
          @click="active = f"
        >
          {{ f.label }}
        </button>
      </div>
      <search class="search">
        <label class="field-label">
          Search stories
          <input
            v-model="search"
            class="field-input"
            type="search"
            placeholder="Type a title or topic"
          />
        </label>
      </search>
    </template>

    <p v-if="loading" class="field-meta" role="status">Loading stories.</p>
    <p v-else-if="error" class="field-error" role="alert">{{ error }}</p>
    <div v-else-if="!items.length" class="empty">
      <p class="field-body">
        {{
          search || active.label !== 'All'
            ? 'No stories match that filter.'
            : 'No stories yet. Our current cohorts are writing theirs.'
        }}
      </p>
      <p v-if="!search && active.label === 'All'" class="empty-act">
        <RouterLink to="/programs/stepup-scholars" class="field-action">
          See StepUp Scholars
        </RouterLink>
        <RouterLink to="/stay-connected" class="thread-link">Stay connected</RouterLink>
      </p>
    </div>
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
      <button type="button" class="thread-tab" :disabled="page <= 1" @click="page--">Newer</button>
      <span class="field-meta field-num">Page {{ page }} of {{ totalPages }}</span>
      <button type="button" class="thread-tab" :disabled="page >= totalPages" @click="page++">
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
.search {
  display: block;
  max-width: 24rem;
  margin-top: 1rem;
  margin-bottom: 0.75rem;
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
.pages {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  margin-top: 1.5rem;
}
.pages .field-meta {
  margin: 0;
}
</style>
