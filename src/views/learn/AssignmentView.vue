<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import RichText from '../../components/learn/RichText.vue';
import StaijaTutorDrawer, {
  type SankoreProbeRequest,
} from '../../components/learn/StaijaTutorDrawer.vue';
import CodeWorkbench from '../../components/learn/workbench/CodeWorkbench.vue';
import DiagramWorkbench from '../../components/learn/workbench/DiagramWorkbench.vue';
import SkeletonGroup from '../../components/ui/SkeletonGroup.vue';
import SkeletonText from '../../components/ui/SkeletonText.vue';
import { useAuth } from '../../composables/useAuth';
import { draftStorageKey, useWorkbenchDraft } from '../../composables/useWorkbenchDraft';
import { storage } from '../../config/firebase';
import {
  CourseService,
  EnrollmentService,
  SubmissionService,
  WorkbenchService,
  submitAssignment,
  toMillis,
  type TimestampLike,
} from '../../services/learn';
import type {
  AssignmentSubmission,
  AssignmentWorkbenchConfig,
  CmsAssignmentSpec,
  CodeLanguage,
  Enrollment,
  SubmissionWorkspacePayload,
  WorkbenchMode,
} from '../../services/types';
import {
  CODE_LANGUAGE_LABELS,
  DEFAULT_CODE_STARTERS,
  DEFAULT_HTML_CSS,
  DEFAULT_HTML_JS,
  GEOMETRY_TEMPLATES,
  MERMAID_TEMPLATES,
} from '../../services/workbenchTemplates';

const route = useRoute();
const router = useRouter();
const { user } = useAuth();

const loading = ref(true);
const error = ref<string | null>(null);
const spec = ref<CmsAssignmentSpec | null>(null);
const workbenchConfig = ref<AssignmentWorkbenchConfig | null>(null);
const enrollment = ref<Enrollment | null>(null);
const previousSubmissions = ref<AssignmentSubmission[]>([]);

// Mode & workspace state
const activeMode = ref<WorkbenchMode>('standard');
const language = ref<CodeLanguage>('python');
const code = ref(DEFAULT_CODE_STARTERS.python);
const cssCode = ref(DEFAULT_HTML_CSS);
const jsCode = ref(DEFAULT_HTML_JS);
const diagramCode = ref(MERMAID_TEMPLATES[0].code);
const geometrySpec = ref(GEOMETRY_TEMPLATES[0].code);
const latestCodeRun = ref<SubmissionWorkspacePayload | null>(null);

// Per-language buffer so switching tabs during exploration doesn't lose edits.
const codeBuffers = ref<Partial<Record<CodeLanguage, string>>>({});

// Standard submission fields (also used for optional notes alongside workspace)
const text = ref('');
const linkUrl = ref('');
const file = ref<File | null>(null);
const submitting = ref(false);

// Sankore AI Tutor state
const tutorOpen = ref(false);
const tutorExpanded = ref(false);
const probeRequest = ref<SankoreProbeRequest | null>(null);
let probeSeq = 0;

const draftKey = computed(() => {
  if (!user.value || !enrollment.value || !spec.value) return null;
  const enrollmentId =
    enrollment.value.id ?? `${enrollment.value.studentId}_${enrollment.value.cohortId}`;
  return draftStorageKey(user.value.uid, enrollmentId, spec.value.slug);
});

const { savedAt, loadDraft, scheduleSave, clearDraft } = useWorkbenchDraft(draftKey);
const hydrated = ref(false);

const allowModeSwitch = computed(() => workbenchConfig.value?.allowModeSwitch ?? true);
const isWorkspaceMode = computed(() => activeMode.value !== 'standard');

const WORKSPACE_MODES: { id: WorkbenchMode; label: string; icon: string }[] = [
  { id: 'code', label: 'Code IDE', icon: 'lucide:terminal' },
  { id: 'diagram', label: 'Concept diagram', icon: 'lucide:network' },
  { id: 'geometry', label: 'STEM graph', icon: 'lucide:compass' },
  { id: 'standard', label: 'Write & upload', icon: 'lucide:file-text' },
];

const accepts = computed(() => {
  if (!spec.value) return '';
  if (spec.value.acceptedFileTypes && spec.value.acceptedFileTypes.length > 0) {
    return spec.value.acceptedFileTypes.join(',');
  }
  return '';
});

const maxBytes = computed(() => (spec.value?.maxFileSizeMb ?? 10) * 1024 * 1024);

const submissionType = computed(() => spec.value?.submissionType ?? 'text');
const allowsText = computed(
  () => submissionType.value === 'text' || submissionType.value === 'text_or_file',
);
const allowsFile = computed(
  () => submissionType.value === 'file' || submissionType.value === 'text_or_file',
);
const allowsLink = computed(() => submissionType.value === 'link');

const activeWorkspacePayload = computed<SubmissionWorkspacePayload | undefined>(() => {
  if (activeMode.value === 'code') {
    if (!code.value.trim()) return undefined;
    return {
      mode: 'code',
      language: language.value,
      code: code.value,
      ...(language.value === 'html' ? { cssCode: cssCode.value, jsCode: jsCode.value } : {}),
      ...(latestCodeRun.value?.output ? { output: latestCodeRun.value.output } : {}),
      ...(latestCodeRun.value?.stderr ? { stderr: latestCodeRun.value.stderr } : {}),
      ...(latestCodeRun.value?.checkResults?.length
        ? { checkResults: latestCodeRun.value.checkResults }
        : {}),
    };
  }
  if (activeMode.value === 'diagram') {
    if (!diagramCode.value.trim()) return undefined;
    return {
      mode: 'diagram',
      diagramCode: diagramCode.value,
    };
  }
  if (activeMode.value === 'geometry') {
    if (!geometrySpec.value.trim()) return undefined;
    return {
      mode: 'geometry',
      geometrySpec: geometrySpec.value,
    };
  }
  return undefined;
});

const canSubmit = computed(() => {
  if (submitting.value || !enrollment.value || !spec.value) return false;
  if (activeWorkspacePayload.value) return true;
  if (allowsText.value && text.value.trim().length > 0) return true;
  if (allowsFile.value && file.value) return true;
  if (allowsLink.value && linkUrl.value.trim().length > 0) return true;
  return false;
});

const instructionsPlain = computed(() => {
  if (!spec.value?.instructions) return '';
  try {
    const doc = spec.value.instructions as {
      content?: Array<{ content?: Array<{ value?: string }> }>;
    };
    return (
      doc.content?.flatMap((c) => c.content?.map((inner) => inner.value || '') || []).join(' ') ||
      ''
    );
  } catch {
    return '';
  }
});

const tutorContextBody = computed(() => {
  const parts: string[] = [];
  if (instructionsPlain.value) {
    parts.push(`Assignment instructions:\n${instructionsPlain.value}`);
  }
  if (activeMode.value === 'code') {
    parts.push(
      `Student's current ${CODE_LANGUAGE_LABELS[language.value]} code:\n\`\`\`${language.value}\n${code.value}\n\`\`\``,
    );
    if (latestCodeRun.value?.stderr) {
      parts.push(`Latest runtime error:\n${latestCodeRun.value.stderr}`);
    } else if (latestCodeRun.value?.output) {
      parts.push(`Latest console output:\n${latestCodeRun.value.output}`);
    }
  } else if (activeMode.value === 'diagram') {
    parts.push(`Student's current Mermaid diagram:\n\`\`\`mermaid\n${diagramCode.value}\n\`\`\``);
  } else if (activeMode.value === 'geometry') {
    parts.push(`Student's current JSXGraph JSON spec:\n\`\`\`json\n${geometrySpec.value}\n\`\`\``);
  } else if (text.value.trim()) {
    parts.push(`Student's current written draft:\n${text.value.trim()}`);
  }
  return parts.join('\n\n');
});

const draftSavedLabel = computed(() => {
  if (!savedAt.value) return '';
  return new Date(savedAt.value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
});

function initWorkspaceState(cfg: AssignmentWorkbenchConfig | null) {
  const defaultLang: CodeLanguage = cfg?.language ?? 'python';
  activeMode.value = cfg?.defaultMode ?? 'standard';
  language.value = defaultLang;
  code.value = cfg?.starterCode ?? DEFAULT_CODE_STARTERS[defaultLang];
  cssCode.value = cfg?.starterCss ?? DEFAULT_HTML_CSS;
  jsCode.value = cfg?.starterJs ?? DEFAULT_HTML_JS;
  diagramCode.value = cfg?.starterDiagram ?? MERMAID_TEMPLATES[0].code;
  geometrySpec.value = cfg?.starterGeometry ?? GEOMETRY_TEMPLATES[0].code;
  codeBuffers.value = { [defaultLang]: code.value };
  latestCodeRun.value = null;

  const restored = loadDraft();
  if (restored) {
    if (allowModeSwitch.value && restored.mode) {
      activeMode.value = restored.mode;
    }
    if (restored.language && (allowModeSwitch.value || !cfg?.language)) {
      language.value = restored.language;
    }
    if (typeof restored.code === 'string') code.value = restored.code;
    if (typeof restored.cssCode === 'string') cssCode.value = restored.cssCode;
    if (typeof restored.jsCode === 'string') jsCode.value = restored.jsCode;
    if (typeof restored.diagramCode === 'string') diagramCode.value = restored.diagramCode;
    if (typeof restored.geometrySpec === 'string') geometrySpec.value = restored.geometrySpec;
    if (typeof restored.textContent === 'string') text.value = restored.textContent;
    if (typeof restored.linkUrl === 'string') linkUrl.value = restored.linkUrl;
    codeBuffers.value[language.value] = code.value;
  }
}

async function load() {
  if (!user.value) return;
  loading.value = true;
  hydrated.value = false;
  error.value = null;
  const slug = route.params.slug as string;
  const requestedCourse = typeof route.query.course === 'string' ? route.query.course : null;
  try {
    const [s, cfg, enrollments] = await Promise.all([
      CourseService.getAssignmentSpecBySlug(slug),
      WorkbenchService.getConfig(slug),
      EnrollmentService.getActiveForStudent(user.value.uid),
    ]);
    spec.value = s;
    workbenchConfig.value = cfg;
    if (!s) {
      error.value = `Assignment "${slug}" not found.`;
      return;
    }
    if (enrollments.length === 0) {
      error.value = 'You are not enrolled in any active course.';
      return;
    }
    const selectedEnrollment = requestedCourse
      ? enrollments.find((item) => item.courseSlug === requestedCourse)
      : enrollments[0];
    if (!selectedEnrollment) {
      error.value = `You are not enrolled in "${requestedCourse}".`;
      return;
    }
    enrollment.value = selectedEnrollment;
    const enrollmentId =
      selectedEnrollment.id ?? `${selectedEnrollment.studentId}_${selectedEnrollment.cohortId}`;
    previousSubmissions.value = await SubmissionService.getSubmissionsForEnrollmentAndAssignment(
      enrollmentId,
      slug,
      user.value.uid,
    );
    initWorkspaceState(cfg);
    hydrated.value = true;
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load assignment.';
  } finally {
    loading.value = false;
  }
}

function handleLanguageChange(nextLang: CodeLanguage) {
  codeBuffers.value[language.value] = code.value;
  language.value = nextLang;
  latestCodeRun.value = null;
  const buffered = codeBuffers.value[nextLang];
  if (buffered !== undefined) {
    code.value = buffered;
  } else if (workbenchConfig.value?.language === nextLang && workbenchConfig.value.starterCode) {
    code.value = workbenchConfig.value.starterCode;
  } else {
    code.value = DEFAULT_CODE_STARTERS[nextLang];
  }
}

function handleAskTutorFromCode(ctx: { code: string; language: CodeLanguage; errorText?: string }) {
  const prompt = ctx.errorText
    ? `I'm working on "${spec.value?.title ?? 'this assignment'}" in ${CODE_LANGUAGE_LABELS[ctx.language]} and hit this error:\n${ctx.errorText}\n\nGuide me with a Socratic hint without giving away the full answer.`
    : `Review my current ${CODE_LANGUAGE_LABELS[ctx.language]} approach for "${spec.value?.title ?? 'this assignment'}" and give me a Socratic hint on what to refine next.`;
  probeRequest.value = {
    id: ++probeSeq,
    text: prompt,
    lens: 'socratic',
    autoSend: true,
  };
  tutorOpen.value = true;
}

function handleAskTutorFromDiagram(ctx: { kind: 'diagram' | 'geometry'; source: string }) {
  const label = ctx.kind === 'diagram' ? 'Mermaid diagram' : 'JSXGraph geometry specification';
  probeRequest.value = {
    id: ++probeSeq,
    text: `Check my ${label} for "${spec.value?.title ?? 'this assignment'}" and guide me on how to make it clearer or fix any syntax issue.`,
    lens: 'socratic',
    autoSend: true,
  };
  tutorOpen.value = true;
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (!f) return;
  if (f.size > maxBytes.value) {
    error.value = `File exceeds the ${spec.value?.maxFileSizeMb ?? 10} MB limit.`;
    input.value = '';
    return;
  }
  error.value = null;
  file.value = f;
}

async function handleSubmit() {
  if (!canSubmit.value || !enrollment.value || !spec.value || !user.value) return;
  submitting.value = true;
  error.value = null;
  try {
    const enrollmentId =
      enrollment.value.id ?? `${enrollment.value.studentId}_${enrollment.value.cohortId}`;

    let fileUrl: string | undefined;
    let fileName: string | undefined;
    if (file.value) {
      const safeName = file.value.name.replace(/[^A-Za-z0-9_.-]/g, '_');
      const path = `submissions/${user.value.uid}/${enrollmentId}/${Date.now()}-${safeName}`;
      const r = storageRef(storage, path);
      await uploadBytes(r, file.value);
      fileUrl = await getDownloadURL(r);
      fileName = file.value.name;
    }

    const result = await submitAssignment({
      enrollmentId,
      assignmentSlug: spec.value.slug,
      textContent: text.value.trim() || undefined,
      fileUrl,
      fileName,
      linkUrl: linkUrl.value.trim() || undefined,
      workspacePayload: activeWorkspacePayload.value,
    });

    clearDraft();

    router.push({
      name: 'learn-submission',
      params: { id: result.submissionId },
      query: enrollment.value.courseSlug ? { course: enrollment.value.courseSlug } : undefined,
    });
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Submission failed.';
  } finally {
    submitting.value = false;
  }
}

function fmtDate(value: TimestampLike) {
  return new Date(toMillis(value)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// Auto-save student draft to localStorage whenever workspace state changes.
watch(
  [activeMode, language, code, cssCode, jsCode, diagramCode, geometrySpec, text, linkUrl],
  () => {
    if (!hydrated.value) return;
    scheduleSave({
      mode: activeMode.value,
      language: language.value,
      code: code.value,
      cssCode: cssCode.value,
      jsCode: jsCode.value,
      diagramCode: diagramCode.value,
      geometrySpec: geometrySpec.value,
      textContent: text.value,
      linkUrl: linkUrl.value,
    });
  },
);

watch([() => route.params.slug, () => route.query.course], () => void load());

onMounted(load);
watch(user, (nextUser, prevUser) => {
  if (nextUser && !prevUser) void load();
});
</script>

<template>
  <article
    class="asg-desk"
    :class="{ 'is-wide': isWorkspaceMode }"
    :data-program="enrollment?.program === 'dynamerge' ? 'dynamerge' : 'stepup'"
  >
    <header class="asg-head">
      <div class="asg-head-top">
        <RouterLink
          :to="
            enrollment?.courseSlug
              ? { name: 'learn-course', params: { slug: enrollment.courseSlug } }
              : '/learn'
          "
          class="lms-back"
        >
          <Icon icon="lucide:arrow-left" width="15" /> Back to course
        </RouterLink>

        <button
          v-if="spec && !loading"
          type="button"
          class="asg-tutor-trigger"
          @click="tutorOpen = true"
        >
          <Icon icon="lucide:sparkles" width="15" />
          Sankore Tutor
        </button>
      </div>

      <template v-if="spec">
        <h1 class="lms-display">{{ spec.title }}</h1>
        <p class="lms-meta asg-meta">
          Assignment | {{ submissionType.replace(/_/g, ' ') }}
          <template v-if="draftSavedLabel"> | Draft saved {{ draftSavedLabel }}</template>
        </p>
      </template>
      <SkeletonGroup
        v-else-if="loading"
        label="Loading assignment"
        class="flex flex-col gap-4 mt-4"
      >
        <SkeletonText size="h1" width="58%" />
        <SkeletonText size="meta" width="28%" />
      </SkeletonGroup>
      <h1 v-else class="lms-display">Assignment unavailable</h1>
    </header>

    <SkeletonGroup v-if="loading" label="Loading assignment content" class="asg-skel-body">
      <SkeletonText size="h3" width="32%" />
      <SkeletonText :lines="4" />
      <span class="skel h-64 w-full !rounded-xl" />
    </SkeletonGroup>

    <div v-else-if="error && !spec" class="asg-state lms-error" role="alert">
      <Icon icon="lucide:alert-circle" width="18" />
      <span>{{ error }}</span>
    </div>

    <template v-else-if="spec">
      <!-- Mode switcher bar -->
      <nav v-if="allowModeSwitch" class="asg-mode-bar" aria-label="Assignment workspace">
        <button
          v-for="m in WORKSPACE_MODES"
          :key="m.id"
          type="button"
          class="asg-mode-tab"
          :class="{ 'is-active': activeMode === m.id }"
          :aria-pressed="activeMode === m.id"
          @click="activeMode = m.id"
        >
          <Icon :icon="m.icon" width="15" />
          <span>{{ m.label }}</span>
        </button>
      </nav>

      <div class="asg-layout" :class="{ 'is-split': isWorkspaceMode }">
        <!-- Left column: Instructions & Previous submissions -->
        <div class="asg-brief-col">
          <section class="asg-instructions lms-prose">
            <h2 class="lms-title">Instructions</h2>
            <div class="asg-rich">
              <RichText :body="spec.instructions" />
            </div>
          </section>

          <section v-if="previousSubmissions.length > 0" class="lms-panel">
            <h2 class="lms-title">Previous submissions</h2>
            <ul class="lms-rows">
              <li v-for="s in previousSubmissions" :key="s.id">
                <RouterLink
                  :to="{
                    name: 'learn-submission',
                    params: { id: s.id },
                    query: enrollment?.courseSlug ? { course: enrollment.courseSlug } : undefined,
                  }"
                  class="lms-row"
                >
                  <Icon icon="lucide:file-check-2" width="17" />
                  <span class="lms-row-title">Submitted {{ fmtDate(s.submittedAt) }}</span>
                  <span class="lms-meta capitalize" :class="s.status === 'graded' ? 'lms-ok' : ''">
                    {{ s.status }}
                  </span>
                </RouterLink>
              </li>
            </ul>
          </section>
        </div>

        <!-- Right column: Interactive Workbench or Standard Submission -->
        <div class="asg-work-col">
          <section v-if="activeMode === 'code'" class="asg-work-panel">
            <h2 class="lms-title mb-3">Code workbench</h2>
            <CodeWorkbench
              :language="language"
              :allow-language-switch="allowModeSwitch || !workbenchConfig?.language"
              :code="code"
              :css-code="cssCode"
              :js-code="jsCode"
              :starter-code="workbenchConfig?.starterCode"
              :starter-css="workbenchConfig?.starterCss"
              :starter-js="workbenchConfig?.starterJs"
              :checks="workbenchConfig?.checks ?? []"
              @update:language="handleLanguageChange"
              @update:code="code = $event"
              @update:css-code="cssCode = $event"
              @update:js-code="jsCode = $event"
              @run-complete="latestCodeRun = $event"
              @ask-tutor="handleAskTutorFromCode"
            />
          </section>

          <section v-else-if="activeMode === 'diagram'" class="asg-work-panel">
            <h2 class="lms-title mb-3">Concept diagram pad</h2>
            <DiagramWorkbench
              kind="diagram"
              :model-value="diagramCode"
              :starter-value="workbenchConfig?.starterDiagram"
              @update:model-value="diagramCode = $event"
              @ask-tutor="handleAskTutorFromDiagram"
            />
          </section>

          <section v-else-if="activeMode === 'geometry'" class="asg-work-panel">
            <h2 class="lms-title mb-3">STEM graph &amp; geometry pad</h2>
            <DiagramWorkbench
              kind="geometry"
              :model-value="geometrySpec"
              :starter-value="workbenchConfig?.starterGeometry"
              @update:model-value="geometrySpec = $event"
              @ask-tutor="handleAskTutorFromDiagram"
            />
          </section>

          <!-- Submit form -->
          <section class="lms-panel asg-submit-panel">
            <h2 class="lms-title">
              {{ isWorkspaceMode ? 'Submit your workspace' : 'Submit your work' }}
            </h2>
            <form class="asg-form" @submit.prevent="handleSubmit">
              <label
                v-if="allowsText || isWorkspaceMode"
                class="lms-label"
                for="assignment-response"
              >
                {{
                  isWorkspaceMode
                    ? 'Reflection or notes for your mentor (optional)'
                    : 'Written response'
                }}
                <textarea
                  id="assignment-response"
                  v-model="text"
                  name="textContent"
                  :rows="isWorkspaceMode ? 3 : 6"
                  :placeholder="
                    isWorkspaceMode
                      ? 'Explain your approach, assumptions, or any questions for your mentor…'
                      : 'Type your response here…'
                  "
                  class="lms-input"
                />
              </label>

              <div v-if="allowsFile && !isWorkspaceMode" class="asg-file-field">
                <label for="assignment-file" class="lms-label">File upload</label>
                <input
                  id="assignment-file"
                  name="file"
                  type="file"
                  :accept="accepts"
                  aria-describedby="assignment-file-hint"
                  class="asg-file-input"
                  @change="onFileChange"
                />
                <p id="assignment-file-hint" class="lms-meta">
                  Max {{ spec.maxFileSizeMb ?? 10 }} MB
                  <template v-if="spec.acceptedFileTypes && spec.acceptedFileTypes.length">
                    | accepts {{ spec.acceptedFileTypes.join(', ') }}
                  </template>
                </p>
                <p v-if="file" class="lms-meta asg-selected">Selected: {{ file.name }}</p>
              </div>

              <label v-if="allowsLink && !isWorkspaceMode" class="lms-label" for="assignment-link">
                Submission link
                <input
                  id="assignment-link"
                  v-model="linkUrl"
                  name="linkUrl"
                  type="url"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  placeholder="https://…"
                  class="lms-input"
                />
              </label>

              <p v-if="error" class="lms-error" role="alert">{{ error }}</p>

              <div class="asg-submit-row">
                <button type="submit" class="lms-action" :disabled="!canSubmit">
                  {{ submitting ? 'Submitting…' : 'Submit assignment' }}
                </button>
                <span v-if="isWorkspaceMode" class="lms-meta">
                  Your current code or diagram and latest run output will be attached.
                </span>
              </div>
            </form>
          </section>
        </div>
      </div>

      <StaijaTutorDrawer
        :open="tutorOpen"
        :lesson-title="spec.title"
        :lesson-body-plain="tutorContextBody"
        :course-title="enrollment?.courseSlug"
        :program="enrollment?.program"
        :probe-request="probeRequest"
        @close="tutorOpen = false"
        @expanded-change="tutorExpanded = $event"
        @probe-handled="probeRequest = null"
      />
    </template>
  </article>
</template>

<style scoped>
.asg-desk {
  max-width: 48rem;
  margin: 0 auto;
  transition: max-width 220ms ease;
}
.asg-desk.is-wide {
  max-width: 82rem;
}
.asg-desk[data-program='dynamerge'] {
  --l-accent: #5edbe7;
  --l-accent-text: #7be5ef;
}
.asg-head {
  padding-bottom: 1.75rem;
  border-bottom: 1px solid var(--l-line);
}
.asg-head-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.asg-tutor-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid var(--l-line);
  border-radius: 0.375rem;
  background: transparent;
  color: var(--l-ink);
  padding: 0.4rem 0.75rem;
  font-size: 0.8125rem;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}
.asg-tutor-trigger:hover {
  border-color: var(--l-accent);
  background: rgba(183, 156, 255, 0.12);
}
.asg-meta {
  margin-top: 0.85rem;
}
.asg-state {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 0;
}
.asg-skel-body {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding-top: 2rem;
}
.asg-mode-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 1.25rem 0 0;
}
.asg-mode-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  border: 1px solid var(--l-line);
  border-radius: 0.45rem;
  background: transparent;
  color: var(--l-ink-dim);
  padding: 0.45rem 0.85rem;
  font-size: 0.875rem;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    color 150ms ease,
    background-color 150ms ease;
}
.asg-mode-tab:hover {
  color: var(--l-ink);
  border-color: var(--l-line-strong);
}
.asg-mode-tab.is-active {
  color: var(--l-ink);
  border-color: var(--l-accent);
  background: rgba(183, 156, 255, 0.14);
}
.asg-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2rem;
  margin-top: 1.5rem;
}
@media (min-width: 1080px) {
  .asg-layout.is-split {
    grid-template-columns: minmax(18rem, 25rem) minmax(0, 1fr);
    align-items: start;
    gap: 2.25rem;
  }
}
.asg-brief-col,
.asg-work-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1.75rem;
}
.asg-instructions {
  margin-top: 0.25rem;
}
.asg-rich {
  margin-top: 1rem;
}
.asg-work-panel {
  padding: 1.25rem;
  border: 1px solid var(--l-line);
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.02);
}
.asg-submit-panel {
  margin-top: 0;
}
.asg-form {
  display: grid;
  gap: 1.5rem;
  margin-top: 1.25rem;
}
.asg-file-field {
  display: grid;
  gap: 0.5rem;
}
.asg-file-input {
  color: var(--l-prose);
  font-size: 0.9375rem;
}
.asg-selected {
  color: var(--l-accent-text);
}
.asg-submit-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
}
</style>
