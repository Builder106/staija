<script setup lang="ts">
import { computed } from 'vue';

type Size = 'meta' | 'body' | 'lead' | 'h3' | 'h2' | 'h1';

const props = withDefaults(defineProps<{ lines?: number; size?: Size; width?: string }>(), {
  lines: 1,
  size: 'body',
});

// Bar height ≈ x-height-ish ink area; gap makes up the rest of the line box.
const METRICS: Record<Size, { bar: string; gap: string }> = {
  meta: { bar: '0.5rem', gap: '0.5rem' },
  body: { bar: '0.625rem', gap: '0.875rem' },
  lead: { bar: '0.75rem', gap: '1rem' },
  h3: { bar: '1.125rem', gap: '0.75rem' },
  h2: { bar: '1.5rem', gap: '0.875rem' },
  h1: { bar: '2.25rem', gap: '1rem' },
};

// Fixed ragged widths so lines read as prose and never jitter between renders.
const RAG = ['100%', '96%', '92%', '98%', '88%'];

const widths = computed(() =>
  Array.from({ length: props.lines }, (_, i) => {
    if (props.width && props.lines === 1) return props.width;
    if (props.lines > 1 && i === props.lines - 1) return '58%';
    return props.width ?? RAG[i % RAG.length];
  }),
);
</script>

<template>
  <div class="skel-text" :style="{ gap: METRICS[size].gap }">
    <span
      v-for="(w, i) in widths"
      :key="i"
      class="skel skel-line"
      :style="{ width: w, height: METRICS[size].bar }"
    />
  </div>
</template>
