<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, defineEmits, defineProps, onMounted, ref } from 'vue';
import { QuizService, submitQuiz, type QuizSubmitResult } from '../../services/learn';
import type { CmsQuiz, QuizAttempt } from '../../services/types';
import UiButton from '../ui/UiButton.vue';
import UiCard from '../ui/UiCard.vue';

const props = defineProps<{
  quizId: string;
  lessonSlug: string;
  enrollmentId: string;
  studentId: string;
  moduleSlug?: string;
}>();

const emit = defineEmits<{
  (e: 'passed', score: number): void;
}>();

const loading = ref(true);
const submitting = ref(false);
const error = ref<string | null>(null);
const quiz = ref<CmsQuiz | null>(null);
const attempts = ref<QuizAttempt[]>([]);
const userAnswers = ref<Record<string, string>>({});
const result = ref<QuizSubmitResult | null>(null);

const bestAttempt = computed(() => {
  if (attempts.value.length === 0) return null;
  return [...attempts.value].sort((a, b) => b.score - a.score)[0];
});

const hasPassed = computed(() => {
  return result.value?.passed || attempts.value.some((a) => a.passed);
});

const isCompleteAnswers = computed(() => {
  if (!quiz.value?.questions) return false;
  return quiz.value.questions.every((q) => !!userAnswers.value[q.id]);
});

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const [fetchedQuiz, fetchedAttempts] = await Promise.all([
      QuizService.getQuizById(props.quizId).then(async (q) => {
        if (q) return q;
        return QuizService.getQuizBySlug(props.quizId);
      }),
      QuizService.getAttemptsForStudent(props.enrollmentId, props.lessonSlug, props.studentId),
    ]);
    quiz.value = fetchedQuiz;
    attempts.value = fetchedAttempts;
    if (fetchedAttempts.some((a) => a.passed)) {
      const highest = [...fetchedAttempts].sort((a, b) => b.score - a.score)[0];
      emit('passed', highest.score);
    }
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Failed to load quiz.';
  } finally {
    loading.value = false;
  }
}

async function handleSubmit() {
  if (!isCompleteAnswers.value || submitting.value) return;
  submitting.value = true;
  error.value = null;
  try {
    const res = await submitQuiz({
      enrollmentId: props.enrollmentId,
      quizId: props.quizId,
      lessonSlug: props.lessonSlug,
      moduleSlug: props.moduleSlug,
      answers: userAnswers.value,
    });
    result.value = res;
    if (res.passed) {
      emit('passed', res.score);
    }
    // Refresh attempt history
    attempts.value = await QuizService.getAttemptsForStudent(
      props.enrollmentId,
      props.lessonSlug,
      props.studentId,
    );
  } catch (err) {
    error.value = (err as { message?: string }).message ?? 'Quiz submission failed.';
  } finally {
    submitting.value = false;
  }
}

function resetQuiz() {
  result.value = null;
  userAnswers.value = {};
  error.value = null;
}

onMounted(load);
</script>

<template>
  <UiCard class="p-6 md:p-8 bg-surface flex flex-col gap-6">
    <div
      v-if="loading"
      class="p-8 text-center text-ink/60 flex items-center justify-center gap-2"
      role="status"
    >
      <Icon icon="lucide:loader-2" width="20" class="animate-spin text-brand-violet" />
      <span>Loading assessment…</span>
    </div>

    <div
      v-else-if="error"
      class="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200 text-sm flex items-center gap-2"
      role="alert"
    >
      <Icon icon="lucide:alert-triangle" width="18" class="shrink-0" />
      <span>{{ error }}</span>
    </div>

    <div v-else-if="!quiz" class="p-8 text-center text-ink/60 text-sm">
      Quiz details could not be found.
    </div>

    <template v-else>
      <!-- Quiz Header & Meta (no eyebrow kicker above title; context sits cleanly below) -->
      <div class="flex flex-col gap-2 pb-5 border-b hairline-ink">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <h2 class="font-display text-xl font-semibold text-ink">{{ quiz.title }}</h2>
          <span
            v-if="hasPassed"
            class="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300"
          >
            <Icon icon="lucide:check-circle-2" width="15" />
            Passed
          </span>
        </div>
        <p v-if="quiz.summary" class="text-sm text-ink/75 leading-relaxed">{{ quiz.summary }}</p>
        <p class="font-mono text-xs text-ink/60 tabular-nums">
          Knowledge check | Pass threshold {{ quiz.passThresholdPercent ?? 70 }}%<template
            v-if="bestAttempt"
          >
            | Best {{ bestAttempt.score }}% ({{ attempts.length }}
            {{ attempts.length === 1 ? 'attempt' : 'attempts' }})</template
          >
        </p>
      </div>

      <!-- Result Banner (shown after submission) -->
      <div
        v-if="result"
        class="p-5 rounded-xl flex flex-col gap-3 border"
        :class="
          result.passed
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/35 dark:border-emerald-800/50 dark:text-emerald-100'
            : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/35 dark:border-rose-800/50 dark:text-rose-100'
        "
        role="status"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <Icon :icon="result.passed ? 'lucide:award' : 'lucide:alert-circle'" width="20" />
            <h3 class="text-base font-semibold">
              {{ result.passed ? 'Quiz passed' : 'Pass threshold not met' }}
            </h3>
          </div>
          <span class="font-mono text-lg font-semibold tabular-nums">{{ result.score }}%</span>
        </div>
        <p class="text-sm">
          You answered
          <strong class="tabular-nums"
            >{{ result.correctCount }} of {{ result.totalQuestions }}</strong
          >
          questions correctly.
          <span v-if="!result.passed">
            Minimum score needed to pass is {{ result.passThresholdPercent }}%. You may retry.
          </span>
        </p>
        <div v-if="!result.passed" class="pt-1">
          <UiButton variant="secondary" @click="resetQuiz">
            <Icon icon="lucide:rotate-ccw" width="14" class="mr-1.5" /> Retake quiz
          </UiButton>
        </div>
      </div>

      <!-- Question List -->
      <div class="flex flex-col gap-8">
        <fieldset
          v-for="(q, qIndex) in quiz.questions"
          :key="q.id"
          class="flex flex-col gap-3 pb-6 border-b hairline-ink last:border-b-0 last:pb-0 m-0 p-0 border-0"
        >
          <legend class="flex items-start gap-2.5 text-base font-semibold text-ink mb-2">
            <span class="font-mono text-sm font-semibold text-brand-violet shrink-0 tabular-nums">
              {{ qIndex + 1 }}.
            </span>
            <span>{{ q.questionText }}</span>
          </legend>

          <div class="flex flex-col gap-2 pl-6">
            <label
              v-for="opt in q.options"
              :key="opt.id"
              class="flex items-center gap-3 p-3.5 rounded-xl border text-sm cursor-pointer transition-colors"
              :class="[
                userAnswers[q.id] === opt.id
                  ? 'border-brand-violet bg-brand-violet/10 text-ink font-medium'
                  : 'hairline-ink hover:border-ink/25 bg-paper/60 text-ink/85',
                result && result.questionFeedback[q.id]?.correctOptionId === opt.id
                  ? '!border-emerald-500 !bg-emerald-50/70 !text-emerald-950 dark:!bg-emerald-950/40 dark:!text-emerald-100 font-semibold'
                  : '',
                result && userAnswers[q.id] === opt.id && !result.questionFeedback[q.id]?.correct
                  ? '!border-rose-400 !bg-rose-50/70 !text-rose-950 dark:!bg-rose-950/40 dark:!text-rose-100'
                  : '',
              ]"
            >
              <input
                type="radio"
                :name="`q_${q.id}`"
                :value="opt.id"
                :disabled="!!result"
                :checked="userAnswers[q.id] === opt.id"
                class="accent-brand-violet w-4 h-4 cursor-pointer focus-ring-brand"
                @change="userAnswers[q.id] = opt.id"
              />
              <span class="flex-1">{{ opt.text }}</span>
              <template v-if="result">
                <Icon
                  v-if="result.questionFeedback[q.id]?.correctOptionId === opt.id"
                  icon="lucide:check-circle"
                  width="16"
                  class="text-emerald-600 dark:text-emerald-400 shrink-0"
                />
                <Icon
                  v-else-if="
                    userAnswers[q.id] === opt.id && !result.questionFeedback[q.id]?.correct
                  "
                  icon="lucide:x-circle"
                  width="16"
                  class="text-rose-600 dark:text-rose-400 shrink-0"
                />
              </template>
            </label>
          </div>

          <!-- Explanation readout after attempt -->
          <div
            v-if="result && result.questionFeedback[q.id]?.explanation"
            class="ml-6 p-3.5 rounded-xl bg-paper text-xs text-ink/75 border hairline-ink flex items-start gap-2 leading-relaxed"
          >
            <Icon icon="lucide:info" width="14" class="text-brand-violet shrink-0 mt-0.5" />
            <span>{{ result.questionFeedback[q.id].explanation }}</span>
          </div>
        </fieldset>
      </div>

      <!-- Action Footer -->
      <div
        v-if="!result"
        class="pt-4 border-t hairline-ink flex items-center justify-between gap-4"
      >
        <span class="text-xs text-ink/60 tabular-nums">
          {{ Object.keys(userAnswers).length }} of {{ quiz.questions.length }} answered
        </span>
        <UiButton
          variant="primary"
          :disabled="!isCompleteAnswers || submitting"
          @click="handleSubmit"
        >
          <Icon v-if="submitting" icon="lucide:loader-2" width="16" class="animate-spin mr-1.5" />
          <span>{{ submitting ? 'Grading…' : 'Submit answers' }}</span>
        </UiButton>
      </div>
    </template>
  </UiCard>
</template>
