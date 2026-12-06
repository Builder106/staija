<script setup lang="ts">
import type { Document } from '@contentful/rich-text-types';
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import RichTextEditor from '../../../components/admin/RichTextEditor.vue';
import CodeEditor from '../../../components/learn/workbench/CodeEditor.vue';
import Container from '../../../components/ui/Container.vue';
import Section from '../../../components/ui/Section.vue';
import UiButton from '../../../components/ui/UiButton.vue';
import UiCard from '../../../components/ui/UiCard.vue';
import UiSelect from '../../../components/ui/UiSelect.vue';
import { useAdminBase } from '../../../composables/useAdminBase';
import { useAuth } from '../../../composables/useAuth';
import { useFormDirty } from '../../../composables/useFormDirty';
import { WorkbenchService } from '../../../services/learn';
import {
  createEntry,
  getEntry,
  normalizeSlug,
  publishEntry,
  updateEntry,
  type AssignmentSpecFields,
} from '../../../services/lmsContent';
import { emptyDocument } from '../../../services/richTextSerializer';
import type { CodeCheckCase, CodeLanguage, WorkbenchMode } from '../../../services/types';
import {
  DEFAULT_CODE_STARTERS,
  DEFAULT_HTML_CSS,
  DEFAULT_HTML_JS,
  GEOMETRY_TEMPLATES,
  MERMAID_TEMPLATES,
} from '../../../services/workbenchTemplates';

const route = useRoute();
const router = useRouter();
const { adminBase } = useAdminBase();
const { user } = useAuth();

const isNew = computed(() => route.params.id === 'new' || !route.params.id);
const id = ref<string | null>(isNew.value ? null : (route.params.id as string));
const loading = ref(!isNew.value);
const saving = ref(false);
const publishing = ref(false);
const error = ref<string | null>(null);
const isPublished = ref(false);
const acceptedFileTypesRaw = ref('');

const form = ref<AssignmentSpecFields>({
  slug: '',
  title: '',
  instructions: emptyDocument(),
  submissionType: 'text_or_file',
  maxFileSizeMb: 10,
  acceptedFileTypes: [],
  dueOffsetDays: undefined,
});

interface WorkbenchFormState {
  defaultMode: WorkbenchMode;
  allowModeSwitch: boolean;
  language: CodeLanguage;
  starterCode: string;
  starterCss: string;
  starterJs: string;
  checks: CodeCheckCase[];
  starterDiagram: string;
  starterGeometry: string;
}

const workbench = ref<WorkbenchFormState>({
  defaultMode: 'standard',
  allowModeSwitch: true,
  language: 'python',
  starterCode: DEFAULT_CODE_STARTERS.python,
  starterCss: DEFAULT_HTML_CSS,
  starterJs: DEFAULT_HTML_JS,
  checks: [],
  starterDiagram: MERMAID_TEMPLATES[0].code,
  starterGeometry: GEOMETRY_TEMPLATES[0].code,
});

const combinedDirtyState = computed(() => ({
  form: form.value,
  workbench: workbench.value,
}));
const { isDirty, markClean } = useFormDirty(combinedDirtyState);

function addCheck() {
  workbench.value.checks.push({
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: '',
    testCode: '',
  });
}

function removeCheck(idx: number) {
  workbench.value.checks.splice(idx, 1);
}

function onWorkbenchLanguageChange(next: string) {
  const lang = next as CodeLanguage;
  workbench.value.language = lang;
  const trimmed = workbench.value.starterCode.trim();
  const isDefaultStarter = Object.values(DEFAULT_CODE_STARTERS).some((s) => s.trim() === trimmed);
  if (!trimmed || isDefaultStarter) {
    workbench.value.starterCode = DEFAULT_CODE_STARTERS[lang];
  }
}

async function persistWorkbench(slug: string) {
  const cleanSlug = normalizeSlug(slug);
  if (!cleanSlug) return;
  const validChecks = workbench.value.checks
    .filter((c) => c.label.trim() && c.testCode.trim())
    .map((c) => ({
      id: c.id || `chk-${Math.random().toString(36).slice(2, 8)}`,
      label: c.label.trim(),
      testCode: c.testCode,
    }));

  await WorkbenchService.saveConfig({
    assignmentSlug: cleanSlug,
    defaultMode: workbench.value.defaultMode,
    allowModeSwitch: workbench.value.allowModeSwitch,
    language: workbench.value.language,
    starterCode: workbench.value.starterCode,
    ...(workbench.value.language === 'html'
      ? { starterCss: workbench.value.starterCss, starterJs: workbench.value.starterJs }
      : {}),
    checks: validChecks,
    starterDiagram: workbench.value.starterDiagram,
    starterGeometry: workbench.value.starterGeometry,
    updatedBy: user.value?.uid,
  });
}

async function load() {
  if (!id.value) return;
  loading.value = true;
  try {
    const entry = await getEntry(id.value);
    isPublished.value = entry.isPublished;
    const f = entry.fields;
    form.value = {
      slug: (f.slug as string) ?? '',
      title: (f.title as string) ?? '',
      instructions: (f.instructions as Document) ?? emptyDocument(),
      submissionType:
        (f.submissionType as 'text' | 'file' | 'link' | 'text_or_file') ?? 'text_or_file',
      maxFileSizeMb: (f.maxFileSizeMb as number) ?? 10,
      acceptedFileTypes: (f.acceptedFileTypes as string[]) ?? [],
      dueOffsetDays: f.dueOffsetDays as number | undefined,
    };
    acceptedFileTypesRaw.value = (form.value.acceptedFileTypes ?? []).join(', ');
    if (form.value.slug) {
      const cfg = await WorkbenchService.getConfig(form.value.slug);
      if (cfg) {
        const lang = cfg.language ?? 'python';
        workbench.value = {
          defaultMode: cfg.defaultMode ?? 'standard',
          allowModeSwitch: cfg.allowModeSwitch ?? true,
          language: lang,
          starterCode: cfg.starterCode ?? DEFAULT_CODE_STARTERS[lang],
          starterCss: cfg.starterCss ?? DEFAULT_HTML_CSS,
          starterJs: cfg.starterJs ?? DEFAULT_HTML_JS,
          checks: cfg.checks ?? [],
          starterDiagram: cfg.starterDiagram ?? MERMAID_TEMPLATES[0].code,
          starterGeometry: cfg.starterGeometry ?? GEOMETRY_TEMPLATES[0].code,
        };
      }
    }
    markClean();
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load assignment.';
  } finally {
    loading.value = false;
  }
}

const canSave = computed(
  () => !!form.value.slug.trim() && !!form.value.title.trim() && !saving.value,
);

function syncAcceptedFileTypes() {
  form.value.acceptedFileTypes = acceptedFileTypesRaw.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function save() {
  if (!canSave.value) return;
  saving.value = true;
  error.value = null;
  syncAcceptedFileTypes();
  try {
    if (id.value) {
      await updateEntry(id.value, { type: 'assignmentSpec', fields: form.value });
    } else {
      const created = await createEntry({ type: 'assignmentSpec', fields: form.value });
      id.value = created.id;
      router.replace({ path: `${adminBase.value}/content/assignments/${created.id}` });
    }
    await persistWorkbench(form.value.slug);
    markClean();
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Save failed.';
  } finally {
    saving.value = false;
  }
}

async function saveAndPublish() {
  if (!canSave.value) return;
  publishing.value = true;
  error.value = null;
  syncAcceptedFileTypes();
  try {
    let entryId = id.value;
    if (entryId) {
      await updateEntry(entryId, { type: 'assignmentSpec', fields: form.value });
    } else {
      const created = await createEntry({ type: 'assignmentSpec', fields: form.value });
      entryId = created.id;
      id.value = created.id;
      router.replace({ path: `${adminBase.value}/content/assignments/${created.id}` });
    }
    await publishEntry(entryId!);
    await persistWorkbench(form.value.slug);
    isPublished.value = true;
    markClean();
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Publish failed.';
  } finally {
    publishing.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-3xl">
        <RouterLink
          :to="`${adminBase}/content/assignments`"
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> All assignments
        </RouterLink>
        <h1 class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2">
          {{ isNew ? 'New assignment' : form.title || 'Edit assignment' }}
        </h1>
        <p class="font-mono text-xs text-ink/60">
          Assignment<template v-if="!isNew">
            |
            <span
              :class="
                isPublished
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              "
            >
              {{ isPublished ? 'Published' : 'Draft' }}
            </span></template
          >
        </p>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-3xl flex flex-col gap-6">
        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <template v-else>
          <UiCard class="p-6 md:p-8 bg-surface flex flex-col gap-5">
            <div class="grid md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-2">
                <label for="assignment-slug" class="text-sm font-medium text-ink">Slug</label>
                <input
                  id="assignment-slug"
                  :value="form.slug"
                  type="text"
                  class="input font-mono"
                  @input="form.slug = ($event.target as HTMLInputElement).value.toLowerCase()"
                  @blur="form.slug = normalizeSlug(form.slug)"
                />
                <p class="text-xs text-ink/55">
                  Lowercase letters, numbers, and hyphens only. Anything else gets normalized on
                  save.
                </p>
              </div>
              <div class="flex flex-col gap-2">
                <label for="assignment-submission-type" class="text-sm font-medium text-ink">
                  Submission type
                </label>
                <UiSelect
                  id="assignment-submission-type"
                  v-model="form.submissionType"
                  :options="[
                    { value: 'text', label: 'Text only' },
                    { value: 'file', label: 'File only' },
                    { value: 'link', label: 'Link only' },
                    { value: 'text_or_file', label: 'Text or file' },
                  ]"
                />
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <label for="assignment-title" class="text-sm font-medium text-ink">Title</label>
              <input id="assignment-title" v-model="form.title" type="text" class="input" />
            </div>
            <div class="grid md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-2">
                <label for="assignment-max-mb" class="text-sm font-medium text-ink">
                  Max file size (MB)
                </label>
                <input
                  id="assignment-max-mb"
                  v-model.number="form.maxFileSizeMb"
                  type="number"
                  min="1"
                  max="50"
                  class="input"
                />
              </div>
              <div class="flex flex-col gap-2">
                <label for="assignment-due-offset" class="text-sm font-medium text-ink">
                  Due offset (days)
                </label>
                <input
                  id="assignment-due-offset"
                  v-model.number="form.dueOffsetDays"
                  type="number"
                  min="0"
                  class="input"
                  placeholder="Days from cohort start"
                />
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <label for="assignment-file-types" class="text-sm font-medium text-ink">
                Accepted file types
                <span class="text-ink/50 font-normal"
                  >(comma-separated MIME types or extensions)</span
                >
              </label>
              <input
                id="assignment-file-types"
                v-model="acceptedFileTypesRaw"
                type="text"
                class="input font-mono"
                placeholder="application/pdf, .docx, image/*"
              />
            </div>
          </UiCard>

          <UiCard class="p-6 md:p-8 bg-surface">
            <h2 class="font-display text-base font-semibold text-ink mb-3">Instructions</h2>
            <RichTextEditor
              v-model="form.instructions!"
              placeholder="What should students do? What does success look like?"
            />
          </UiCard>

          <UiCard class="p-6 md:p-8 bg-surface flex flex-col gap-5">
            <div>
              <h2 class="font-display text-base font-semibold text-ink">In-LMS workbench</h2>
              <p class="text-xs text-ink/60 mt-1">
                Let students complete this assignment directly inside the LMS using the Code IDE,
                Mermaid concept diagram pad, or JSXGraph STEM graph pad.
              </p>
            </div>

            <div class="grid md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-2">
                <label for="wb-default-mode" class="text-sm font-medium text-ink">
                  Default workspace
                </label>
                <UiSelect
                  id="wb-default-mode"
                  v-model="workbench.defaultMode"
                  :options="[
                    { value: 'standard', label: 'Write & upload (standard)' },
                    { value: 'code', label: 'Code IDE' },
                    { value: 'diagram', label: 'Concept diagram (Mermaid)' },
                    { value: 'geometry', label: 'STEM graph (JSXGraph)' },
                  ]"
                />
              </div>
              <div class="flex flex-col gap-2">
                <label for="wb-language" class="text-sm font-medium text-ink">
                  Default code language
                </label>
                <UiSelect
                  id="wb-language"
                  :model-value="workbench.language"
                  :options="[
                    { value: 'python', label: 'Python (Pyodide)' },
                    { value: 'javascript', label: 'JavaScript' },
                    { value: 'typescript', label: 'TypeScript' },
                    { value: 'html', label: 'HTML / CSS / JS preview' },
                  ]"
                  @update:model-value="onWorkbenchLanguageChange"
                />
              </div>
            </div>

            <label class="inline-flex items-center gap-2.5 text-sm text-ink cursor-pointer w-fit">
              <input
                v-model="workbench.allowModeSwitch"
                type="checkbox"
                class="rounded border-ink/25 text-brand-violet focus:ring-brand-violet"
              />
              Allow students to switch between workspace tools (IDE, Diagram, Graph, Write)
            </label>

            <template v-if="workbench.defaultMode === 'code'">
              <div class="flex flex-col gap-2">
                <label class="text-sm font-medium text-ink">
                  {{ workbench.language === 'html' ? 'Starter HTML (index.html)' : 'Starter code' }}
                </label>
                <CodeEditor
                  v-model="workbench.starterCode"
                  :language="workbench.language"
                  min-height="180px"
                  aria-label="Starter code"
                />
              </div>

              <template v-if="workbench.language === 'html'">
                <div class="grid md:grid-cols-2 gap-4">
                  <div class="flex flex-col gap-2">
                    <label class="text-sm font-medium text-ink">Starter CSS (styles.css)</label>
                    <CodeEditor
                      v-model="workbench.starterCss"
                      language="css"
                      min-height="140px"
                      aria-label="Starter CSS"
                    />
                  </div>
                  <div class="flex flex-col gap-2">
                    <label class="text-sm font-medium text-ink">Starter JS (script.js)</label>
                    <CodeEditor
                      v-model="workbench.starterJs"
                      language="javascript"
                      min-height="140px"
                      aria-label="Starter JS"
                    />
                  </div>
                </div>
              </template>

              <div v-else class="flex flex-col gap-3">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <p class="text-sm font-medium text-ink">Self-check test cases</p>
                    <p class="text-xs text-ink/55">
                      Optional assertions students can run before submitting (e.g.
                      <code>assert summarize([2, 4]) == 3</code> in Python or
                      <code>if (summarize([2, 4]) !== 3) throw new Error('Expected 3')</code> in
                      JS/TS).
                    </p>
                  </div>
                  <UiButton variant="secondary" @click="addCheck">
                    <Icon icon="lucide:plus" width="14" /> Add check
                  </UiButton>
                </div>

                <div
                  v-for="(chk, idx) in workbench.checks"
                  :key="chk.id"
                  class="rounded-xl border hairline-ink p-4 flex flex-col gap-3"
                >
                  <div class="flex items-center gap-2">
                    <input
                      v-model="chk.label"
                      type="text"
                      class="input flex-1"
                      placeholder="Check description (e.g. Computes mean of positive numbers)"
                    />
                    <button
                      type="button"
                      class="text-xs text-rose-400 hover:underline px-2 py-1"
                      @click="removeCheck(idx)"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    v-model="chk.testCode"
                    rows="2"
                    class="input font-mono text-xs py-2"
                    placeholder="Assertion code appended after student script"
                  />
                </div>
              </div>
            </template>

            <div v-else-if="workbench.defaultMode === 'diagram'" class="flex flex-col gap-2">
              <label class="text-sm font-medium text-ink">Starter Mermaid diagram</label>
              <CodeEditor
                v-model="workbench.starterDiagram"
                language="plain"
                min-height="160px"
                aria-label="Starter Mermaid diagram"
              />
            </div>

            <div v-else-if="workbench.defaultMode === 'geometry'" class="flex flex-col gap-2">
              <label class="text-sm font-medium text-ink"
                >Starter JSXGraph JSON specification</label
              >
              <CodeEditor
                v-model="workbench.starterGeometry"
                language="json"
                min-height="180px"
                aria-label="Starter JSXGraph JSON"
              />
            </div>
          </UiCard>

          <p v-if="error" class="text-sm text-rose-700 dark:text-rose-300" role="alert">
            {{ error }}
          </p>

          <div class="flex flex-wrap gap-2">
            <UiButton variant="secondary" :disabled="!canSave || saving" @click="save">
              <Icon v-if="saving" icon="lucide:loader-2" width="14" class="animate-spin" />
              {{ saving ? 'Saving…' : 'Save draft' }}
            </UiButton>
            <UiButton
              variant="primary"
              :disabled="!canSave || publishing || (isPublished && !isDirty)"
              @click="saveAndPublish"
            >
              <Icon v-if="publishing" icon="lucide:loader-2" width="14" class="animate-spin" />
              <Icon v-else-if="isPublished && !isDirty" icon="lucide:check" width="14" />
              <template v-if="publishing">Publishing…</template>
              <template v-else-if="isPublished && !isDirty">Published</template>
              <template v-else>Save &amp; publish</template>
            </UiButton>
          </div>
        </template>
      </Container>
    </Section>
  </div>
</template>

<style scoped>
.input {
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  border-radius: 0.75rem;
  border: 1px solid color-mix(in srgb, var(--color-ink) 12%, transparent);
  background: var(--color-paper);
  color: var(--color-ink);
  font-size: 0.875rem;
}
.input:focus {
  outline: none;
  border-color: var(--color-brand-violet);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-brand-violet) 50%, transparent);
}
</style>
