<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import Container from '../../../components/ui/Container.vue';
import Section from '../../../components/ui/Section.vue';
import UiButton from '../../../components/ui/UiButton.vue';
import UiCard from '../../../components/ui/UiCard.vue';
import { useAdminBase } from '../../../composables/useAdminBase';
import { useFormDirty } from '../../../composables/useFormDirty';
import {
  createEntry,
  getEntry,
  normalizeSlug,
  publishEntry,
  updateEntry,
  type QuizFields,
} from '../../../services/lmsContent';

const route = useRoute();
const router = useRouter();
const { adminBase } = useAdminBase();

const isNew = computed(() => route.params.id === 'new' || !route.params.id);
const id = ref<string | null>(isNew.value ? null : (route.params.id as string));
const loading = ref(!isNew.value);
const saving = ref(false);
const publishing = ref(false);
const error = ref<string | null>(null);
const isPublished = ref(false);

const form = ref<QuizFields>({
  slug: '',
  title: '',
  summary: '',
  passThresholdPercent: 70,
  questions: [],
});
const { isDirty, markClean } = useFormDirty(form);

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
      summary: (f.summary as string) ?? '',
      passThresholdPercent: (f.passThresholdPercent as number) ?? 70,
      questions: (f.questions as QuizFields['questions']) ?? [],
    };
    markClean();
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load quiz.';
  } finally {
    loading.value = false;
  }
}

const canSave = computed(
  () => !!form.value.slug.trim() && !!form.value.title.trim() && !saving.value,
);

function addQuestion() {
  const qId = `q_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const opt1Id = `opt_${Date.now()}_1`;
  const opt2Id = `opt_${Date.now()}_2`;
  form.value.questions.push({
    id: qId,
    questionText: '',
    options: [
      { id: opt1Id, text: '' },
      { id: opt2Id, text: '' },
    ],
    correctOptionId: opt1Id,
    explanation: '',
  });
}

function removeQuestion(index: number) {
  form.value.questions.splice(index, 1);
}

function addOption(qIndex: number) {
  const optId = `opt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  form.value.questions[qIndex].options.push({ id: optId, text: '' });
}

function removeOption(qIndex: number, optIndex: number) {
  const q = form.value.questions[qIndex];
  if (q.options.length <= 2) return;
  const removedOpt = q.options.splice(optIndex, 1)[0];
  if (q.correctOptionId === removedOpt.id && q.options.length > 0) {
    q.correctOptionId = q.options[0].id;
  }
}

function moveQuestion(index: number, direction: 'up' | 'down') {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= form.value.questions.length) return;
  const temp = form.value.questions[index];
  form.value.questions[index] = form.value.questions[targetIndex];
  form.value.questions[targetIndex] = temp;
}

async function save() {
  if (!canSave.value) return;
  saving.value = true;
  error.value = null;
  try {
    if (id.value) {
      await updateEntry(id.value, { type: 'quiz', fields: form.value });
    } else {
      const created = await createEntry({ type: 'quiz', fields: form.value });
      id.value = created.id;
      router.replace({ path: `${adminBase.value}/content/quizzes/${created.id}` });
    }
    markClean();
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to save quiz.';
  } finally {
    saving.value = false;
  }
}

async function publish() {
  if (!id.value) return;
  publishing.value = true;
  error.value = null;
  try {
    if (isDirty.value) await save();
    await publishEntry(id.value);
    isPublished.value = true;
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to publish quiz.';
  } finally {
    publishing.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="flex flex-col bg-paper min-h-screen">
    <Section class="!pt-10 !pb-8 border-b hairline-ink">
      <Container class="max-w-4xl">
        <RouterLink
          :to="`${adminBase}/content?tab=quizzes`"
          class="text-sm text-ink/60 hover:text-ink mb-4 inline-flex items-center gap-1.5 focus-ring-brand"
        >
          <Icon icon="lucide:arrow-left" width="14" /> Back to content
        </RouterLink>
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1
              class="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-2"
            >
              {{ isNew ? 'New quiz' : form.title || 'Edit quiz' }}
            </h1>
            <p class="font-mono text-xs text-ink/60">
              LMS Authoring<template v-if="!isNew">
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
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <UiButton variant="secondary" :disabled="!canSave || saving" @click="save">
              {{ saving ? 'Saving…' : 'Save draft' }}
            </UiButton>
            <UiButton v-if="!isNew" variant="primary" :disabled="publishing" @click="publish">
              {{ publishing ? 'Publishing…' : 'Publish' }}
            </UiButton>
          </div>
        </div>
      </Container>
    </Section>

    <Section class="!py-10">
      <Container class="max-w-4xl flex flex-col gap-6">
        <UiCard
          v-if="error"
          role="alert"
          class="p-4 border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200 text-sm flex items-center gap-2"
        >
          <Icon icon="lucide:alert-triangle" width="18" class="shrink-0" />
          {{ error }}
        </UiCard>

        <UiCard v-if="loading" class="p-10 bg-surface text-center" role="status">
          <Icon icon="lucide:loader-2" width="24" class="animate-spin text-brand-violet mx-auto" />
        </UiCard>

        <template v-else>
          <!-- Primary Settings Card -->
          <UiCard class="p-6 md:p-8 bg-surface flex flex-col gap-6">
            <h2 class="font-display text-lg font-semibold text-ink">Quiz settings</h2>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-2">
                <label for="quiz-title" class="text-sm font-medium text-ink">Title</label>
                <input
                  id="quiz-title"
                  v-model="form.title"
                  type="text"
                  placeholder="e.g. Python Basics Knowledge Check"
                  class="w-full min-h-11 px-3.5 py-2 rounded-xl border hairline-ink bg-paper text-ink text-sm focus:border-brand-violet focus-ring-brand"
                  @input="isNew && !form.slug && (form.slug = normalizeSlug(form.title))"
                />
              </div>

              <div class="flex flex-col gap-2">
                <label for="quiz-slug" class="text-sm font-medium text-ink">Slug</label>
                <input
                  id="quiz-slug"
                  v-model="form.slug"
                  type="text"
                  placeholder="e.g. python-basics-check"
                  class="w-full min-h-11 px-3.5 py-2 rounded-xl border hairline-ink bg-paper text-ink text-sm font-mono focus:border-brand-violet focus-ring-brand"
                  @blur="form.slug = normalizeSlug(form.slug)"
                />
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <label for="quiz-summary" class="text-sm font-medium text-ink">
                Summary / Instructions
              </label>
              <textarea
                id="quiz-summary"
                v-model="form.summary"
                rows="2"
                placeholder="Brief summary of what this quiz evaluates…"
                class="w-full px-3.5 py-2.5 rounded-xl border hairline-ink bg-paper text-ink text-sm focus:border-brand-violet focus-ring-brand resize-y"
              ></textarea>
            </div>

            <div class="flex flex-col gap-2 max-w-xs">
              <label for="quiz-threshold" class="text-sm font-medium text-ink">
                Passing threshold (%)
              </label>
              <div class="flex items-center gap-2">
                <input
                  id="quiz-threshold"
                  v-model.number="form.passThresholdPercent"
                  type="number"
                  min="0"
                  max="100"
                  class="w-24 min-h-11 px-3.5 py-2 rounded-xl border hairline-ink bg-paper text-ink text-sm tabular-nums focus:border-brand-violet focus-ring-brand"
                />
                <span class="text-xs text-ink/60">% required to pass</span>
              </div>
            </div>
          </UiCard>

          <!-- Question Builder Card -->
          <UiCard class="p-6 md:p-8 bg-surface flex flex-col gap-6">
            <div class="flex items-center justify-between gap-4">
              <div>
                <h2 class="font-display text-lg font-semibold text-ink tabular-nums">
                  Questions ({{ form.questions.length }})
                </h2>
                <p class="text-xs text-ink/60 mt-1">
                  Configure questions, options, and explanations.
                </p>
              </div>
              <UiButton variant="secondary" @click="addQuestion">
                <Icon icon="lucide:plus" width="14" class="mr-1" /> Add question
              </UiButton>
            </div>

            <div
              v-if="form.questions.length === 0"
              class="p-8 text-center border-2 border-dashed hairline-ink rounded-xl"
            >
              <Icon icon="lucide:help-circle" width="32" class="mx-auto text-ink/30 mb-2" />
              <p class="text-sm font-medium text-ink/70">No questions added yet.</p>
              <p class="text-xs text-ink/55 mt-1">
                Click "Add question" to begin adding multiple-choice questions.
              </p>
            </div>

            <div v-else class="flex flex-col gap-6">
              <div
                v-for="(q, qIndex) in form.questions"
                :key="q.id"
                class="p-5 border hairline-ink rounded-xl bg-paper flex flex-col gap-4 relative group"
              >
                <!-- Question Header / Actions -->
                <div class="flex items-center justify-between gap-2 pb-3 border-b hairline-ink">
                  <span class="font-mono text-xs font-semibold text-brand-violet tabular-nums">
                    Question {{ qIndex + 1 }}
                  </span>
                  <div class="flex items-center gap-1">
                    <button
                      type="button"
                      class="p-1.5 rounded-lg text-ink/55 hover:text-ink hover:bg-ink/5 disabled:opacity-30 focus-ring-brand"
                      :disabled="qIndex === 0"
                      title="Move up"
                      aria-label="Move question up"
                      @click="moveQuestion(qIndex, 'up')"
                    >
                      <Icon icon="lucide:arrow-up" width="16" />
                    </button>
                    <button
                      type="button"
                      class="p-1.5 rounded-lg text-ink/55 hover:text-ink hover:bg-ink/5 disabled:opacity-30 focus-ring-brand"
                      :disabled="qIndex === form.questions.length - 1"
                      title="Move down"
                      aria-label="Move question down"
                      @click="moveQuestion(qIndex, 'down')"
                    >
                      <Icon icon="lucide:arrow-down" width="16" />
                    </button>
                    <button
                      type="button"
                      class="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 ml-2 focus-ring-brand"
                      title="Delete question"
                      aria-label="Delete question"
                      @click="removeQuestion(qIndex)"
                    >
                      <Icon icon="lucide:trash-2" width="16" />
                    </button>
                  </div>
                </div>

                <!-- Question Prompt -->
                <div class="flex flex-col gap-1.5">
                  <label :for="`q-prompt-${q.id}`" class="text-xs font-semibold text-ink/75">
                    Question prompt
                  </label>
                  <input
                    :id="`q-prompt-${q.id}`"
                    v-model="q.questionText"
                    type="text"
                    placeholder="e.g. What keyword is used to define a function in Python?"
                    class="w-full min-h-10 px-3.5 py-2 rounded-xl border hairline-ink bg-surface text-ink text-sm focus:border-brand-violet focus-ring-brand"
                  />
                </div>

                <!-- Options -->
                <div class="flex flex-col gap-2">
                  <div class="text-xs font-semibold text-ink/75 flex items-center justify-between">
                    <span>Options (select correct answer)</span>
                    <button
                      type="button"
                      class="text-xs text-brand-violet hover:underline font-medium inline-flex items-center gap-1 focus-ring-brand"
                      @click="addOption(qIndex)"
                    >
                      <Icon icon="lucide:plus" width="12" /> Add option
                    </button>
                  </div>

                  <div class="flex flex-col gap-2">
                    <div
                      v-for="(opt, optIndex) in q.options"
                      :key="opt.id"
                      class="flex items-center gap-3"
                    >
                      <input
                        :id="`q_${q.id}_opt_${opt.id}`"
                        type="radio"
                        :name="`correct_${q.id}`"
                        :checked="q.correctOptionId === opt.id"
                        class="accent-brand-violet w-4 h-4 cursor-pointer"
                        @change="q.correctOptionId = opt.id"
                      />
                      <input
                        v-model="opt.text"
                        type="text"
                        :placeholder="`Option ${optIndex + 1}`"
                        class="flex-1 min-h-10 px-3 py-1.5 rounded-xl border hairline-ink bg-surface text-ink text-sm focus:border-brand-violet focus-ring-brand"
                      />
                      <button
                        type="button"
                        class="p-1.5 rounded-lg text-ink/45 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-20 focus-ring-brand"
                        :disabled="q.options.length <= 2"
                        title="Remove option"
                        aria-label="Remove option"
                        @click="removeOption(qIndex, optIndex)"
                      >
                        <Icon icon="lucide:x" width="16" />
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Explanation -->
                <div class="flex flex-col gap-1.5 pt-2 border-t hairline-ink">
                  <label :for="`q-expl-${q.id}`" class="text-xs font-semibold text-ink/75">
                    Explanation (shown after attempt)
                  </label>
                  <input
                    :id="`q-expl-${q.id}`"
                    v-model="q.explanation"
                    type="text"
                    placeholder="e.g. 'def' stands for define and initiates a function header in Python."
                    class="w-full min-h-10 px-3.5 py-1.5 rounded-xl border hairline-ink bg-surface text-ink text-xs focus:border-brand-violet focus-ring-brand"
                  />
                </div>
              </div>
            </div>
          </UiCard>
        </template>
      </Container>
    </Section>
  </div>
</template>
