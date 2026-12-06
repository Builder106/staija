<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { buildHtmlPreviewDocument, runCode, type RunnerPhase } from '../../../services/codeRunner';
import type {
  CheckExecutionResult,
  CodeCheckCase,
  CodeLanguage,
  SubmissionWorkspacePayload,
} from '../../../services/types';
import {
  CODE_LANGUAGE_LABELS,
  DEFAULT_CODE_STARTERS,
  DEFAULT_HTML_CSS,
  DEFAULT_HTML_JS,
} from '../../../services/workbenchTemplates';
import CodeEditor, { type EditorLanguage } from './CodeEditor.vue';

const props = withDefaults(
  defineProps<{
    language: CodeLanguage;
    allowLanguageSwitch?: boolean;
    code: string;
    cssCode?: string;
    jsCode?: string;
    starterCode?: string;
    starterCss?: string;
    starterJs?: string;
    checks?: CodeCheckCase[];
  }>(),
  {
    allowLanguageSwitch: true,
    cssCode: '',
    jsCode: '',
    checks: () => [],
  },
);

const emit = defineEmits<{
  (e: 'update:language', lang: CodeLanguage): void;
  (e: 'update:code', value: string): void;
  (e: 'update:cssCode', value: string): void;
  (e: 'update:jsCode', value: string): void;
  (e: 'run-complete', payload: SubmissionWorkspacePayload): void;
  (e: 'ask-tutor', context: { code: string; language: CodeLanguage; errorText?: string }): void;
}>();

const LANGUAGES: CodeLanguage[] = ['python', 'javascript', 'typescript', 'html'];

type WebTab = 'html' | 'css' | 'js';
type OutputTab = 'console' | 'checks' | 'preview';

const activeWebTab = ref<WebTab>('html');
const activeOutputTab = ref<OutputTab>(props.language === 'html' ? 'preview' : 'console');
const phase = ref<RunnerPhase>('idle');
const stdout = ref('');
const stderr = ref('');
const durationMs = ref<number | null>(null);
const checkResults = ref<CheckExecutionResult[]>([]);

// HTML/CSS/JS live preview state
const previewRunId = ref('');
const previewSrcDoc = ref('');

const isHtml = computed(() => props.language === 'html');
const hasChecks = computed(() => props.checks.length > 0 && !isHtml.value);
const passedCount = computed(() => checkResults.value.filter((c) => c.passed).length);

const activeEditorLanguage = computed<EditorLanguage>(() => {
  if (!isHtml.value) return props.language;
  if (activeWebTab.value === 'css') return 'css';
  if (activeWebTab.value === 'js') return 'javascript';
  return 'html';
});

const activeEditorValue = computed({
  get(): string {
    if (!isHtml.value) return props.code;
    if (activeWebTab.value === 'css') return props.cssCode;
    if (activeWebTab.value === 'js') return props.jsCode;
    return props.code;
  },
  set(val: string) {
    if (!isHtml.value) {
      emit('update:code', val);
      return;
    }
    if (activeWebTab.value === 'css') emit('update:cssCode', val);
    else if (activeWebTab.value === 'js') emit('update:jsCode', val);
    else emit('update:code', val);
  },
});

function buildPayload(): SubmissionWorkspacePayload {
  return {
    mode: 'code',
    language: props.language,
    code: props.code,
    ...(isHtml.value ? { cssCode: props.cssCode, jsCode: props.jsCode } : {}),
    ...(stdout.value ? { output: stdout.value } : {}),
    ...(stderr.value ? { stderr: stderr.value } : {}),
    ...(checkResults.value.length > 0 ? { checkResults: checkResults.value } : {}),
  };
}

function handlePreviewMessage(event: MessageEvent) {
  const data = event.data as {
    type?: string;
    runId?: string;
    level?: string;
    text?: string;
  } | null;
  if (!data || data.type !== 'staija-preview-console' || data.runId !== previewRunId.value) {
    return;
  }
  const line = data.text ?? '';
  if (data.level === 'error' || data.level === 'warn') {
    stderr.value = stderr.value ? `${stderr.value}\n${line}` : line;
  } else {
    stdout.value = stdout.value ? `${stdout.value}\n${line}` : line;
  }
  emit('run-complete', buildPayload());
}

onMounted(() => {
  window.addEventListener('message', handlePreviewMessage);
  if (isHtml.value) {
    refreshPreview();
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('message', handlePreviewMessage);
});

watch(
  () => props.language,
  (next) => {
    stdout.value = '';
    stderr.value = '';
    durationMs.value = null;
    checkResults.value = [];
    if (next === 'html') {
      activeOutputTab.value = 'preview';
      refreshPreview();
    } else {
      activeOutputTab.value = 'console';
    }
  },
);

function refreshPreview() {
  stdout.value = '';
  stderr.value = '';
  durationMs.value = null;
  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  previewRunId.value = runId;
  previewSrcDoc.value = buildHtmlPreviewDocument(props.code, props.cssCode, props.jsCode, runId);
  activeOutputTab.value = 'preview';
  emit('run-complete', buildPayload());
}

async function handleRun(runChecks: boolean) {
  if (phase.value !== 'idle') return;
  if (props.language === 'html') {
    refreshPreview();
    return;
  }

  stdout.value = '';
  stderr.value = '';
  durationMs.value = null;
  if (runChecks) {
    activeOutputTab.value = 'checks';
  } else {
    activeOutputTab.value = 'console';
  }

  try {
    const result = await runCode(props.language, props.code, runChecks ? props.checks : [], {
      onStatus: (p) => {
        phase.value = p;
      },
    });
    stdout.value = result.stdout;
    stderr.value = result.stderr;
    durationMs.value = result.durationMs;
    if (runChecks) {
      checkResults.value = result.checkResults;
    }
    emit('run-complete', buildPayload());
  } finally {
    phase.value = 'idle';
  }
}

function handleReset() {
  if (isHtml.value) {
    emit('update:code', props.starterCode ?? DEFAULT_CODE_STARTERS.html);
    emit('update:cssCode', props.starterCss ?? DEFAULT_HTML_CSS);
    emit('update:jsCode', props.starterJs ?? DEFAULT_HTML_JS);
    refreshPreview();
    return;
  }
  emit('update:code', props.starterCode ?? DEFAULT_CODE_STARTERS[props.language]);
  stdout.value = '';
  stderr.value = '';
  checkResults.value = [];
  durationMs.value = null;
}

function selectLanguage(lang: CodeLanguage) {
  if (lang === props.language) return;
  emit('update:language', lang);
}

function askTutor() {
  const combinedCode = isHtml.value
    ? `<!-- index.html -->\n${props.code}\n\n/* styles.css */\n${props.cssCode}\n\n// script.js\n${props.jsCode}`
    : props.code;
  emit('ask-tutor', {
    code: combinedCode,
    language: props.language,
    errorText: stderr.value || undefined,
  });
}
</script>

<template>
  <div class="ide-shell">
    <!-- Top toolbar -->
    <div class="ide-bar">
      <div class="ide-bar-left">
        <div v-if="allowLanguageSwitch" class="ide-lang-tabs" role="tablist" aria-label="Language">
          <button
            v-for="lang in LANGUAGES"
            :key="lang"
            type="button"
            role="tab"
            :aria-selected="language === lang"
            class="ide-tab"
            :class="{ 'is-active': language === lang }"
            @click="selectLanguage(lang)"
          >
            {{ CODE_LANGUAGE_LABELS[lang] }}
          </button>
        </div>
        <span v-else class="ide-lang-badge">{{ CODE_LANGUAGE_LABELS[language] }}</span>
      </div>

      <div class="ide-bar-right">
        <button type="button" class="ide-ghost-btn" @click="handleReset">
          <Icon icon="lucide:rotate-ccw" width="14" />
          Reset
        </button>
        <button type="button" class="ide-ghost-btn" @click="askTutor">
          <Icon icon="lucide:sparkles" width="14" />
          Ask Sankore
        </button>
        <button
          v-if="hasChecks"
          type="button"
          class="ide-check-btn"
          :disabled="phase !== 'idle'"
          @click="handleRun(true)"
        >
          <Icon icon="lucide:check-check" width="14" />
          Run checks
        </button>
        <button
          type="button"
          class="ide-run-btn"
          :disabled="phase !== 'idle'"
          @click="handleRun(false)"
        >
          <Icon
            :icon="phase !== 'idle' ? 'lucide:loader-2' : 'lucide:play'"
            width="14"
            :class="{ 'animate-spin': phase !== 'idle' }"
          />
          <span>
            {{
              phase === 'booting'
                ? 'Starting Python…'
                : phase === 'running'
                  ? 'Running…'
                  : isHtml
                    ? 'Update preview'
                    : 'Run'
            }}
          </span>
        </button>
      </div>
    </div>

    <!-- File tabs for HTML/CSS/JS mode -->
    <div v-if="isHtml" class="ide-file-tabs" role="tablist" aria-label="Project files">
      <button
        type="button"
        role="tab"
        :aria-selected="activeWebTab === 'html'"
        class="ide-file-tab"
        :class="{ 'is-active': activeWebTab === 'html' }"
        @click="activeWebTab = 'html'"
      >
        index.html
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeWebTab === 'css'"
        class="ide-file-tab"
        :class="{ 'is-active': activeWebTab === 'css' }"
        @click="activeWebTab = 'css'"
      >
        styles.css
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeWebTab === 'js'"
        class="ide-file-tab"
        :class="{ 'is-active': activeWebTab === 'js' }"
        @click="activeWebTab = 'js'"
      >
        script.js
      </button>
    </div>

    <!-- Editor -->
    <CodeEditor
      v-model="activeEditorValue"
      :language="activeEditorLanguage"
      min-height="290px"
      :aria-label="`${CODE_LANGUAGE_LABELS[language]} code editor`"
      @run="handleRun(false)"
    />

    <!-- Output / Preview / Checks pane -->
    <div class="ide-output">
      <div class="ide-output-bar">
        <div class="ide-output-tabs" role="tablist" aria-label="Output panels">
          <button
            v-if="isHtml"
            type="button"
            role="tab"
            :aria-selected="activeOutputTab === 'preview'"
            class="ide-tab"
            :class="{ 'is-active': activeOutputTab === 'preview' }"
            @click="activeOutputTab = 'preview'"
          >
            Preview
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeOutputTab === 'console'"
            class="ide-tab"
            :class="{ 'is-active': activeOutputTab === 'console' }"
            @click="activeOutputTab = 'console'"
          >
            Console
          </button>
          <button
            v-if="hasChecks"
            type="button"
            role="tab"
            :aria-selected="activeOutputTab === 'checks'"
            class="ide-tab"
            :class="{ 'is-active': activeOutputTab === 'checks' }"
            @click="activeOutputTab = 'checks'"
          >
            Checks
            <span v-if="checkResults.length > 0" class="ide-tab-count">
              {{ passedCount }}/{{ checkResults.length }}
            </span>
          </button>
        </div>

        <div class="ide-output-meta">
          <span v-if="durationMs !== null" class="lms-meta">{{ durationMs }} ms</span>
          <span v-else class="lms-meta">Press Cmd/Ctrl + Enter to run</span>
        </div>
      </div>

      <!-- Sandboxed HTML preview -->
      <div v-if="isHtml && activeOutputTab === 'preview'" class="ide-preview-wrap">
        <iframe
          title="Live HTML preview"
          sandbox="allow-scripts"
          :srcdoc="previewSrcDoc"
          class="ide-preview-frame"
        />
      </div>

      <!-- Console output -->
      <div
        v-else-if="activeOutputTab === 'console'"
        class="ide-console"
        role="log"
        aria-live="polite"
      >
        <p v-if="phase === 'booting'" class="ide-console-hint">
          Downloading Python WebAssembly runtime on first run… subsequent runs execute locally.
        </p>
        <p v-else-if="!stdout && !stderr" class="ide-console-hint">
          Output from print() or console.log() appears here.
        </p>
        <pre v-if="stdout" class="ide-stdout">{{ stdout }}</pre>
        <pre v-if="stderr" class="ide-stderr">{{ stderr }}</pre>
      </div>

      <!-- Self-check results -->
      <div v-else-if="activeOutputTab === 'checks'" class="ide-checks">
        <p v-if="checkResults.length === 0" class="ide-console-hint">
          Run checks to test your solution against {{ checks.length }} automated
          {{ checks.length === 1 ? 'case' : 'cases' }}.
        </p>
        <ul v-else class="ide-check-list">
          <li
            v-for="item in checkResults"
            :key="item.id"
            class="ide-check-row"
            :class="item.passed ? 'is-pass' : 'is-fail'"
          >
            <Icon
              :icon="item.passed ? 'lucide:check-circle-2' : 'lucide:x-circle'"
              width="16"
              class="shrink-0 mt-0.5"
            />
            <div class="min-w-0 flex-1">
              <p class="ide-check-label">{{ item.label }}</p>
              <p v-if="item.message" class="ide-check-msg">{{ item.message }}</p>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ide-shell {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.ide-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.ide-bar-left,
.ide-bar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.ide-lang-tabs,
.ide-output-tabs,
.ide-file-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.ide-tab,
.ide-file-tab {
  appearance: none;
  background: transparent;
  border: 1px solid var(--l-line, rgba(251, 248, 255, 0.14));
  border-radius: 0.375rem;
  padding: 0.35rem 0.65rem;
  font-family: var(--l-mono);
  font-size: 0.75rem;
  color: var(--l-ink-dim);
  cursor: pointer;
  transition:
    border-color 160ms ease,
    color 160ms ease,
    background-color 160ms ease;
}

.ide-tab:hover,
.ide-file-tab:hover {
  color: var(--l-ink);
  border-color: var(--l-line-strong);
}

.ide-tab.is-active,
.ide-file-tab.is-active {
  color: var(--l-ink);
  border-color: var(--l-accent);
  background: rgba(183, 156, 255, 0.14);
}

.ide-tab-count {
  margin-left: 0.35rem;
  opacity: 0.85;
}

.ide-lang-badge {
  font-family: var(--l-mono);
  font-size: 0.75rem;
  color: var(--l-ink-dim);
  padding: 0.35rem 0.65rem;
  border: 1px solid var(--l-line);
  border-radius: 0.375rem;
}

.ide-ghost-btn,
.ide-check-btn,
.ide-run-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border-radius: 0.375rem;
  padding: 0.4rem 0.75rem;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    opacity 150ms ease,
    border-color 150ms ease,
    background-color 150ms ease;
}

.ide-ghost-btn {
  background: transparent;
  border: 1px solid var(--l-line);
  color: var(--l-ink-dim);
}

.ide-ghost-btn:hover {
  color: var(--l-ink);
  border-color: var(--l-line-strong);
}

.ide-check-btn {
  background: rgba(94, 219, 231, 0.12);
  border: 1px solid rgba(94, 219, 231, 0.4);
  color: #7be5ef;
}

.ide-check-btn:hover:not(:disabled) {
  background: rgba(94, 219, 231, 0.2);
}

.ide-run-btn {
  background: var(--l-accent, #b79cff);
  border: 1px solid var(--l-accent, #b79cff);
  color: #160a33;
  font-weight: 600;
}

.ide-run-btn:hover:not(:disabled) {
  opacity: 0.92;
}

.ide-run-btn:disabled,
.ide-check-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ide-output {
  border: 1px solid var(--l-line);
  border-radius: 0.5rem;
  background: rgba(14, 6, 33, 0.85);
  overflow: hidden;
}

.ide-output-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--l-line);
}

.ide-output-meta {
  font-size: 0.75rem;
}

.ide-console,
.ide-checks {
  padding: 0.85rem 1rem;
  min-height: 120px;
  max-height: 260px;
  overflow: auto;
}

.ide-console-hint {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--l-ink-faint);
  font-family: var(--l-mono);
}

.ide-stdout,
.ide-stderr {
  margin: 0;
  font-family: var(--l-mono);
  font-size: 0.8125rem;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.ide-stdout {
  color: var(--l-ink);
}

.ide-stderr {
  color: #fda4af;
  margin-top: 0.5rem;
}

.ide-preview-wrap {
  background: #0e0621;
}

.ide-preview-frame {
  display: block;
  width: 100%;
  height: 280px;
  border: 0;
  background: #ffffff;
}

.ide-check-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.ide-check-row {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.55rem 0.75rem;
  border-radius: 0.375rem;
  border: 1px solid var(--l-line);
  font-size: 0.8125rem;
}

.ide-check-row.is-pass {
  border-color: rgba(110, 231, 183, 0.35);
  color: #a7f3d0;
  background: rgba(16, 185, 129, 0.08);
}

.ide-check-row.is-fail {
  border-color: rgba(253, 164, 175, 0.35);
  color: #fecdd3;
  background: rgba(244, 63, 94, 0.08);
}

.ide-check-label {
  margin: 0;
  font-weight: 500;
}

.ide-check-msg {
  margin: 0.25rem 0 0;
  font-family: var(--l-mono);
  font-size: 0.75rem;
  opacity: 0.85;
}
</style>
