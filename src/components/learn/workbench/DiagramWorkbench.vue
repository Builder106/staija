<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { GEOMETRY_TEMPLATES, MERMAID_TEMPLATES } from '../../../services/workbenchTemplates';
import JsxGraphViewer from '../JsxGraphViewer.vue';
import MermaidViewer from '../MermaidViewer.vue';
import CodeEditor from './CodeEditor.vue';

const props = withDefaults(
  defineProps<{
    kind: 'diagram' | 'geometry';
    modelValue: string;
    starterValue?: string;
  }>(),
  {},
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'ask-tutor', context: { kind: 'diagram' | 'geometry'; source: string }): void;
}>();

const templates = computed(() =>
  props.kind === 'diagram' ? MERMAID_TEMPLATES : GEOMETRY_TEMPLATES,
);

// Debounce live rendering so rapid typing in Mermaid/JSXGraph never flickers.
const renderedSource = ref(props.modelValue);
let renderTimer: number | null = null;

watch(
  () => props.modelValue,
  (next) => {
    if (renderTimer !== null) window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(() => {
      renderedSource.value = next;
    }, 320);
  },
);

watch(
  () => props.kind,
  () => {
    renderedSource.value = props.modelValue;
  },
);

onBeforeUnmount(() => {
  if (renderTimer !== null) window.clearTimeout(renderTimer);
});

function applyTemplate(code: string) {
  emit('update:modelValue', code);
  renderedSource.value = code;
}

function handleReset() {
  const fallback = props.starterValue ?? templates.value[0]?.code ?? '';
  applyTemplate(fallback);
}

function forceRender() {
  if (renderTimer !== null) window.clearTimeout(renderTimer);
  renderedSource.value = props.modelValue;
}
</script>

<template>
  <div class="diag-shell">
    <div class="diag-bar">
      <div class="diag-templates">
        <span class="lms-meta">Templates</span>
        <button
          v-for="tpl in templates"
          :key="tpl.id"
          type="button"
          class="diag-chip"
          @click="applyTemplate(tpl.code)"
        >
          {{ tpl.label }}
        </button>
      </div>
      <div class="diag-actions">
        <button type="button" class="diag-ghost-btn" @click="handleReset">
          <Icon icon="lucide:rotate-ccw" width="14" />
          Reset
        </button>
        <button
          type="button"
          class="diag-ghost-btn"
          @click="emit('ask-tutor', { kind, source: modelValue })"
        >
          <Icon icon="lucide:sparkles" width="14" />
          Ask Sankore
        </button>
      </div>
    </div>

    <div class="diag-split">
      <div class="diag-pane">
        <p class="diag-pane-label">
          {{ kind === 'diagram' ? 'Mermaid definition' : 'JSXGraph JSON specification' }}
        </p>
        <CodeEditor
          :model-value="modelValue"
          :language="kind === 'diagram' ? 'plain' : 'json'"
          min-height="320px"
          :aria-label="kind === 'diagram' ? 'Mermaid diagram source' : 'JSXGraph geometry JSON'"
          @update:model-value="emit('update:modelValue', $event)"
          @run="forceRender"
        />
      </div>

      <div class="diag-pane">
        <p class="diag-pane-label">Live preview</p>
        <div class="diag-preview-box">
          <MermaidViewer v-if="kind === 'diagram'" :code="renderedSource" />
          <JsxGraphViewer v-else :spec="renderedSource" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.diag-shell {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.diag-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}

.diag-templates,
.diag-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.diag-chip,
.diag-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border: 1px solid var(--l-line);
  border-radius: 0.375rem;
  background: transparent;
  color: var(--l-ink-dim);
  padding: 0.35rem 0.65rem;
  font-size: 0.75rem;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    color 150ms ease;
}

.diag-chip:hover,
.diag-ghost-btn:hover {
  color: var(--l-ink);
  border-color: var(--l-line-strong);
}

.diag-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.85rem;
}

@media (min-width: 960px) {
  .diag-split {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}

.diag-pane {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-width: 0;
}

.diag-pane-label {
  margin: 0;
  font-family: var(--l-mono);
  font-size: 0.75rem;
  color: var(--l-ink-faint);
}

.diag-preview-box {
  min-height: 320px;
}

.diag-preview-box :deep(> div) {
  margin-top: 0;
  margin-bottom: 0;
}
</style>
