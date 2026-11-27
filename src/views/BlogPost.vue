<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import RichText from '../components/learn/RichText.vue';
import { getBlogPost, type BlogPost } from '../services/content';

// One story, opened from the margin of the field.
const route = useRoute();
const post = ref<BlogPost | null>(null);
const loading = ref(true);
const notFound = ref(false);

const meta = computed(() => {
  if (!post.value) return '';
  const date = new Date(post.value.publishedAt).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return [post.value.author, date, post.value.readingTime].filter(Boolean).join(' | ');
});

async function load() {
  const slug = route.params.slug as string;
  loading.value = true;
  notFound.value = false;
  try {
    const result = await getBlogPost(slug);
    post.value = result;
    notFound.value = !result;
  } finally {
    loading.value = false;
  }
}
watch(() => route.params.slug, load);
onMounted(load);
</script>

<template>
  <div class="story">
    <p class="back"><RouterLink to="/blog" class="thread-link">All stories</RouterLink></p>

    <p v-if="loading" class="field-meta" role="status">Loading the story.</p>
    <template v-else-if="notFound || !post">
      <h1 class="field-display">That story isn't here.</h1>
      <p class="field-body">
        It may have moved. <RouterLink to="/blog">See every story</RouterLink>.
      </p>
    </template>
    <article v-else>
      <h1 class="field-title story-title">{{ post.title }}</h1>
      <p class="field-meta">{{ meta }}</p>
      <p v-if="post.dek" class="field-lede">{{ post.dek }}</p>
      <figure v-if="post.hero" class="hero">
        <img :src="post.hero" alt="" width="1200" height="675" loading="lazy" />
      </figure>
      <div class="body">
        <RichText :body="post.body" />
      </div>
    </article>
  </div>
</template>

<style scoped>
/* design-system: REDESIGN.md 2026-11-27 | one story */
.story {
  padding-top: clamp(1.5rem, 1rem + 4vh, 4rem);
}
.back {
  margin: 0 0 1.5rem;
  font-size: 0.9375rem;
}
.story-title {
  font-size: clamp(2rem, 1.3rem + 2.4vw, 3.2rem);
}
.hero {
  margin: 2rem 0 0;
}
.hero img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}
.body {
  margin-top: 2rem;
  max-width: 36rem;
  font-size: 1.0625rem;
  line-height: 1.65;
}
</style>
