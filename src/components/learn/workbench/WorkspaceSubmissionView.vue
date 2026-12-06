<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, ref } from 'vue';
import {
  buildHtmlPreviewDocument,
  runCode,
  type RunnerPhase,
} from '../../../services/codeRunner';
import type { SubmissionWorkspacePayload } from '../../../services/types';
import { CODE_LANGUAGE_LABELS } from '../../../services/workbenchTemplates';
import JsxGraphViewer from '../JsxGraphViewer.vue';
import MermaidViewer from '../MermaidViewer.vue';
import CodeEditor, { type EditorLanguage } from './CodeEditor.vue';

const props = defineProps<{
  payload: SubmissionWorkspacePayload;
}>();

const activeWebTab = ref<'html' | 'css' | 'js'>('html');
const showSource = ref(false);
const showPreview = ref(props.payload.language === 'html');
const rerunPhase = ref<RunnerPhase>('idle');
const liveStdout = ref<string | null>(null);
const liveStderr = ref<string | null>(null);
const liveDuration = ref<number | null>(null);

const isHtml = computed(() => props.payload.mode === 'code' && props.payload.language === 'html');

const codeEditorLang = computed<EditorLanguage>(() => {
  if (props.payload.mode === 'diagram') return 'plain';
  if (props.payload.mode === 'geometry') return 'json';
  if (isHtml.value) {
    if (activeWebTab.value === 'css') return 'css';
    if (activeWebTab.value === 'js') return 'javascript';
    return 'html';
  }
  return props.payload.language ?? 'python';
});

const displayedCode = computed(() => {
  if (props.payload.mode === 'diagram') return props.payload.diagramCode ?? '';
  if (props.payload.mode === 'geometry') return props.payload.geometrySpec ?? '';
  if (isHtml.value) {
    if (activeWebTab.value === 'css') return props.payload.cssCode ?? '';
    if (activeWebTab.value === 'js') return props.payload.jsCode ?? '';
  }
  return props.payload.code ?? '';
});

const previewSrcDoc = computed(() => {
  if (!isHtml.value) return '';
  return buildHtmlPreviewDocument(
    props.payload.code ?? '',
    props.payload.cssCode ?? '',
    props.payload.jsCode ?? '',
    'review-preview',
  );
});

const passedChecks = computed(
  () => (props.payload.checkResults ?? []).filter((c) => c.passed).length,
);

const effectiveStdout = computed(() => liveStdout.value ?? props.payload.output ?? '');
const effectiveStderr = computed(() => liveStderr.value ?? props.payload.stderr ?? '');

async function handleRerun() {
  if (props.payload.mode !== 'code' || !props.payload.language || props.payload.language === 'html') {
    return;
  }
  if (rerunPhase.value !== 'idle') return;
  try {
    const res = await runCode(props.payload.language, props.payload.code ?? '', [], {
      onStatus: (p) => {
        rerunPhase.value = p;
      },
    });
    liveStdout.value = res.stdout;
    liveStderr.value = res.stderr;
    liveDuration.value = res.durationMs;
  } finally {
    rerunPhase.value = 'idle';
  }
}
</script>

<template>
  <div class="wsv-shell">
    <!-- Code submission -->
    <template v-if="payload.mode === 'code'">
      <div class="wsv-header">
        <span class="wsv-tag">
          Code submission | {{ payload.language ? CODE_LANGUAGE_LABELS[payload.language] : 'Code' }}
        </span>
        <div class="wsv-actions">
          <button
            v-if="isHtml"
            type="button"
            class="wsv-btn"
            @click="showPreview = !showPreview"
          >
            <Icon :icon="showPreview ? 'lucide:code-2' : 'lucide:eye'" width="14" />
            {{ showPreview ? 'Hide preview' : 'Show preview' }}
          </button>
          <button
            v-else-if="payload.language"
            type="button"
            class="wsv-btn"
            :disabled="rerunPhase !== 'idle'"
            @click="handleRerun"
          >
            <Icon
              :icon="rerunPhase !== 'idle' ? 'lucide:loader-2' : 'lucide:play'"
              width="14"
              :class="{ 'animate-spin': rerunPhase !== 'idle' }"
            />
            {{
              rerunPhase === 'booting'
                ? 'Starting Python…'
                : rerunPhase === 'running'
                  ? 'Running…'
                  : 'Run code'
            }}
          </button>
        </div>
      </div>

      <div v-if="isHtml" class="wsv-tabs">
        <button
          type="button"
          class="wsv-tab"
          :class="{ 'is-active': activeWebTab === 'html' }"
          @click="activeWebTab = 'html'"
        >
          index.html
        </button>
        <button
          type="button"
          class="wsv-tab"
          :class="{ 'is-active': activeWebTab === 'css' }"
          @click="activeWebTab = 'css'"
        >
          styles.css
        </button>
        <button
          type="button"
          class="wsv-tab"
          :class="{ 'is-active': activeWebTab === 'js' }"
          @click="activeWebTab = 'js'"
        >
          script.js
        </button>
      </div>

      <CodeEditor
        :model-value="displayedCode"
        :language="codeEditorLang"
        :read-only="true"
        min-height="200px"
        aria-label="Submitted code"
      />

      <div v-if="isHtml && showPreview" class="wsv-preview">
        <p class="wsv-subhead">Sandboxed HTML preview</p>
        <iframe
          title="Submitted HTML preview"
          sandbox="allow-scripts"
          :srcdoc="previewSrcDoc"
          class="wsv-iframe"
        />
      </div>

      <div v-if="effectiveStdout || effectiveStderr" class="wsv-console">
        <p class="wsv-subhead">
          {{ liveDuration !== null ? `Live run output (${liveDuration} ms)` : 'Captured output' }}
        </p>
        <pre v-if="effectiveStdout" class="wsv-stdout">{{ effectiveStdout }}</pre>
        <pre v-if="effectiveStderr" class="wsv-stderr">{{ effectiveStderr }}</pre>
      </div>

      <div v-if="payload.checkResults && payload.checkResults.length > 0" class="wsv-checks">
        <p class="wsv-subhead">
          Self-checks | {{ passedChecks }} of {{ payload.checkResults.length }} passed
        </p>
        <ul class="wsv-check-list">
          <li
            v-for="item in payload.checkResults"
            :key="item.id"
            class="wsv-check-item"
            :class="item.passed ? 'is-pass' : 'is-fail'"
          >
            <Icon :icon="item.passed ? 'lucide:check-circle-2' : 'lucide:x-circle'" width="15" />
            <span>{{ item.label }}</span>
            <span v-if="item.message" class="wsv-check-msg">{{ item.message }}</span>
          </li>
        </ul>
      </div>
    </template>

    <!-- Diagram / Geometry submission -->
    <template v-else>
      <div class="wsv-header">
        <span class="wsv-tag">
          {{ payload.mode === 'diagram' ? 'Concept diagram (Mermaid)' : 'STEM graph (JSXGraph)' }}
        </span>
        <button type="button" class="wsv-btn" @click="showSource = !showSource">
          <Icon icon="lucide:code-2" width="14" />
          {{ showSource ? 'Hide source' : 'Inspect source' }}
        </button>
      </div>

      <MermaidViewer v-if="payload.mode === 'diagram' && payload.diagramCode" :code="payload.diagramCode" />
      <JsxGraphViewer
        v-else-if="payload.mode === 'geometry' && payload.geometrySpec"
        :spec="payload.geometrySpec"
      />

      <CodeEditor
        v-if="showSource"
        :model-value="displayedCode"
        :language="codeEditorLang"
        :read-only="true"
        min-height="160px"
        aria-label="Submitted diagram source"
      />
    </template>
  </div>
</template>

<style scoped>
.wsv-shell {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.wsv-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.wsv-tag {
  font-family: var(--l-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  color: var(--l-ink-dim, rgba(251, 248, 255, 0.72));
}

.wsv-actions,
.wsv-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.wsv-btn,
.wsv-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border: 1px solid var(--l-line, rgba(251, 248, 255, 0.14));
  border-radius: 0.375rem;
  background: transparent;
  color: var(--l-ink-dim, rgba(251, 248, 255, 0.78));
  padding: 0.35rem 0.65rem;
  font-size: 0.75rem;
  font-family: var(--l-mono, ui-monospace, monospace);
  cursor: pointer;
}

.wsv-btn:hover:not(:disabled),
.wsv-tab:hover,
.wsv-tab.is-active {
  color: var(--l-ink, #fbf8ff);
  border-color: var(--l-accent, #b79cff);
}

.wsv-subhead {
  margin: 0 0 0.45rem;
  font-family: var(--l-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  color: var(--l-ink-faint, rgba(203, 191, 242, 0.6));
}

.wsv-console,
.wsv-checks,
.wsv-preview {
  padding: 0.85rem 1rem;
  border: 1px solid var(--l-line, rgba(251, 248, 255, 0.14));
  border-radius: 0.5rem;
  background: rgba(14, 6, 33, 0.78);
}

.wsv-stdout,
.wsv-stderr {
  margin: 0;
  font-family: var(--l-mono, ui-monospace, monospace);
  font-size: 0.8125rem;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.wsv-stdout {
  color: var(--l-ink, #fbf8ff);
}

.wsv-stderr {
  color: #fda4af;
  margin-top: 0.45rem;
}

.wsv-iframe {
  display: block;
  width: 100%;
  height: 260px;
  border: 0;
  border-radius: 0.375rem;
  background: #ffffff;
}

.wsv-check-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.wsv-check-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
}

.wsv-check-item.is-pass {
  color: #a7f3d0;
}

.wsv-check-item.is-fail {
  color: #fecdd3;
}

.wsv-check-msg {
  font-family: var(--l-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  opacity: 0.8;
}
</style>
