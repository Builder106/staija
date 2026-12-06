<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import { renderWithPalette, type MermaidPalette } from '../../utils/mermaidRender';
import { normalizeMermaidSource } from '../../utils/mermaidSource';

const props = withDefaults(defineProps<{ code: string; palette?: MermaidPalette }>(), {
  palette: 'lms',
});

const svgContent = ref('');
const error = ref<string | null>(null);
const rendering = ref(false);

// Generate unique ID per instance
const diagramId = `mermaid-${Math.random().toString(36).substring(2, 9)}`;

async function renderDiagram() {
  if (!props.code || !props.code.trim()) return;

  rendering.value = true;
  error.value = null;

  try {
    const cleanCode = normalizeMermaidSource(props.code);
    const { svg } = await renderWithPalette(diagramId, cleanCode, props.palette);
    svgContent.value = svg;
  } catch (err) {
    console.warn('Mermaid render error:', err);
    error.value = 'This diagram could not be drawn. Its source is below.';
  } finally {
    rendering.value = false;
  }
}

onMounted(() => {
  renderDiagram();
});

watch(
  () => props.code,
  () => {
    nextTick(renderDiagram);
  },
);
</script>

<template>
  <figure class="mermaid-figure">
    <figcaption class="mermaid-caption">Diagram</figcaption>

    <div v-if="rendering" class="mermaid-state" role="status">Drawing the diagram…</div>

    <div v-else-if="error" class="mermaid-error" role="alert">
      <p>{{ error }}</p>
      <pre>{{ code }}</pre>
    </div>

    <div v-else class="mermaid-svg-wrapper" v-html="svgContent" />
  </figure>
</template>

<style scoped>
.mermaid-figure {
  margin: 0.75rem 0;
  padding: 0.75rem 0;
  border-top: 1px solid var(--l-line, rgba(251, 248, 255, 0.16));
  border-bottom: 1px solid var(--l-line, rgba(251, 248, 255, 0.16));
}

.mermaid-caption {
  margin-bottom: 0.5rem;
  font-size: 0.8rem;
  color: var(--l-muted, #cbbff2);
}

.mermaid-state {
  padding: 2rem 0;
  text-align: center;
  font-size: 0.8rem;
  color: var(--l-muted, #cbbff2);
}

.mermaid-error {
  font-size: 0.8rem;
  color: var(--l-danger, #ff9c94);
}

.mermaid-error p {
  margin: 0 0 0.4rem;
}

.mermaid-error pre {
  margin: 0;
  padding: 0.6rem;
  overflow-x: auto;
  border: 1px solid var(--l-line, rgba(251, 248, 255, 0.16));
  border-radius: 0.4rem;
  font-family: var(--l-mono, ui-monospace, monospace);
  font-size: 0.72rem;
  color: var(--l-prose, #ede7fb);
}

.mermaid-svg-wrapper {
  display: flex;
  justify-content: center;
  overflow-x: auto;
  min-height: 120px;
}

.mermaid-svg-wrapper :deep(svg) {
  max-width: 100%;
  height: auto;
}
</style>
