<script setup lang="ts">
import { Icon } from '@iconify/vue';
import mermaid from 'mermaid';
import { defineProps, nextTick, onMounted, ref, watch } from 'vue';

const props = defineProps<{
  code: string;
}>();

const svgContent = ref('');
const error = ref<string | null>(null);
const rendering = ref(false);

// Generate unique ID per instance
const diagramId = `mermaid-${Math.random().toString(36).substring(2, 9)}`;

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'loose',
  fontFamily: 'Inter, system-ui, sans-serif',
});

async function renderDiagram() {
  if (!props.code || !props.code.trim()) return;

  rendering.value = true;
  error.value = null;

  try {
    const cleanCode = props.code.trim();
    const { svg } = await mermaid.render(diagramId, cleanCode);
    svgContent.value = svg;
  } catch (err) {
    console.warn('Mermaid render error:', err);
    error.value = 'Could not render interactive diagram. Raw code shown below.';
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
  <div
    class="my-4 rounded-xl border border-ink/15 bg-ink-static p-4 text-paper-static overflow-hidden"
  >
    <div
      class="flex items-center justify-between border-b border-paper-static/15 pb-2.5 mb-3 text-xs font-medium text-paper-static/80 font-mono"
    >
      <span class="flex items-center gap-1.5">
        <Icon icon="lucide:network" width="14" class="text-brand-sky" />
        Interactive concept map
      </span>
    </div>

    <div
      v-if="rendering"
      class="py-8 text-center text-xs text-paper-static/60 flex items-center justify-center gap-2"
      role="status"
    >
      <Icon icon="lucide:loader-2" width="16" class="animate-spin text-brand-sky" />
      Rendering diagram...
    </div>

    <div
      v-else-if="error"
      class="p-3 bg-rose-950/50 border border-rose-400/30 rounded-xl text-xs text-rose-200"
      role="alert"
    >
      <p class="font-medium mb-1">{{ error }}</p>
      <pre
        class="bg-black/40 p-2.5 rounded-lg overflow-x-auto text-[11px] font-mono text-paper-static/80"
        >{{ code }}</pre>
    </div>

    <div
      v-else
      class="mermaid-svg-wrapper flex justify-center items-center overflow-x-auto p-2 min-h-[120px]"
      v-html="svgContent"
    />
  </div>
</template>

<style scoped>
.mermaid-svg-wrapper :deep(svg) {
  max-width: 100%;
  height: auto;
}
</style>
