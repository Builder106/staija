<script setup lang="ts">
import { Icon } from '@iconify/vue';
import 'katex/dist/katex.min.css';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  askLmsTutorStream,
  deleteTutorSession,
  getTutorSession,
  listTutorSessions,
  saveTutorPage,
  type AskLmsTutorPayload,
  type AskLmsTutorResult,
  type TutorAnnotationDoc,
  type TutorSessionRecord,
  type TutorStreamEvent,
} from '../../services/learn';
import { renderTutorMarkdown } from '../../utils/tutorMarkdown';
import JsxGraphViewer from './JsxGraphViewer.vue';
import MermaidViewer from './MermaidViewer.vue';
import SankoreSigil, { type SankoreLens } from './SankoreSigil.vue';

export interface SankoreProbeRequest {
  id: number;
  text: string;
  lens: SankoreLens;
  autoSend: boolean;
}

interface ConceptNode {
  id: string;
  parentId: string | null;
  question: string;
  title: string;
  /** What the answer is about (lesson title, highlighted passage, or question), used for "Try another way" titles. */
  subject: string;
  lens: SankoreLens;
  answer: string;
  suggestedFollowUps: string[];
  pinned?: boolean;
  createdAt: number;
}

interface FolioPlate {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  annotations?: TutorAnnotationDoc[];
}

interface LensDefinition {
  id: SankoreLens;
  label: string;
  /** One line on what the student gets, shown on the start screen. */
  hint: string;
  /** Short title for an answer in this style, e.g. "Draw Newton's Second Law". */
  titleFor: (subject: string) => string;
  starterPrompt: (lessonTitle: string) => string;
  reframePrompt: (subject: string) => string;
  quotePrompt: (passage: string) => string;
  systemPrefix: string;
}

// Lens ids are shared with LessonView and the tutor backend. Only labels and prompts are user-facing.
const LENSES: LensDefinition[] = [
  {
    id: 'standard',
    label: 'Explain it',
    hint: 'A plain explanation',
    titleFor: (c) => `Explain ${c}`,
    starterPrompt: (t) => `Explain "${t}" in plain words with one everyday example.`,
    reframePrompt: (c) => `Explain "${c}" more simply, with an everyday example.`,
    quotePrompt: (p) => `Explain this part of the lesson: "${p}"`,
    systemPrefix: '',
  },
  {
    id: 'socratic',
    label: 'Give me hints',
    hint: 'One step at a time, you do the work',
    titleFor: (c) => `Hints for ${c}`,
    starterPrompt: (t) =>
      `Help me work through "${t}" with hints and questions, one at a time, without giving me the answer.`,
    reframePrompt: (c) => `Give me a hint about "${c}" and ask me one question.`,
    quotePrompt: (p) => `Give me hints to understand this part of the lesson: "${p}"`,
    systemPrefix:
      '[Socratic Guiding Mode] Please guide me step-by-step with probing questions rather than giving away the answer directly: ',
  },
  {
    id: 'deep',
    label: 'Go deeper',
    hint: 'The reasons behind it',
    titleFor: (c) => `Go deeper into ${c}`,
    starterPrompt: (t) => `Go deeper into "${t}": show the math and the reasoning behind it.`,
    reframePrompt: (c) => `Go deeper into "${c}": the math, the reasoning, and the edge cases.`,
    quotePrompt: (p) => `Go deeper into the reasoning behind this part of the lesson: "${p}"`,
    systemPrefix:
      '[Deep Theory Mode] Please explain this in rigorous depth with foundational STEM principles and mathematics: ',
  },
  {
    id: 'diagram',
    label: 'Draw it',
    hint: 'A diagram of how it fits together',
    titleFor: (c) => `Draw ${c}`,
    starterPrompt: (t) => `Draw a diagram that shows how the ideas in "${t}" fit together.`,
    reframePrompt: (c) => `Draw "${c}" as a diagram.`,
    quotePrompt: (p) => `Draw a diagram of this part of the lesson: "${p}"`,
    systemPrefix:
      '[Visual Concept Mode] Please generate a clear Mermaid diagram or interactive geometry plot illustrating this concept: ',
  },
  {
    id: 'practice',
    label: 'Test me',
    hint: 'A few questions to check yourself',
    titleFor: (c) => `Test me on ${c}`,
    starterPrompt: (t) => `Test me on "${t}" with one short problem.`,
    reframePrompt: (c) => `Test me on "${c}" with one short problem.`,
    quotePrompt: (p) => `Test me on this part of the lesson with one short problem: "${p}"`,
    systemPrefix:
      '[Practice Exercise Mode] Please provide a short practice scenario or question to test my understanding: ',
  },
];

const lensById = Object.fromEntries(LENSES.map((l) => [l.id, l])) as Record<
  SankoreLens,
  LensDefinition
>;

const props = defineProps<{
  open: boolean;
  lessonTitle: string;
  lessonBodyPlain: string;
  courseTitle?: string;
  program?: string;
  probeRequest?: SankoreProbeRequest | null;
  initialQuestionContext?: {
    questionText: string;
    userAnswerText?: string;
    explanation?: string;
  };
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'expanded-change', expanded: boolean): void;
  (e: 'probe-handled'): void;
}>();

const activeTab = ref<'studio' | 'folio' | 'archive'>('studio');
const isExpanded = ref(false);
const activeLens = ref<SankoreLens>('standard');

const inputQuestion = ref('');
const loading = ref(false);
const error = ref<string | null>(null);

const nodes = ref<ConceptNode[]>([]);
const activeNodeId = ref<string | null>(null);
const folioPlates = ref<FolioPlate[]>([]);
const studentNotes = ref('');
const stageContainer = ref<HTMLElement | null>(null);

const activeSessionId = ref<string | null>(null);
const pastSessions = ref<TutorSessionRecord[]>([]);
const loadingSessions = ref(false);

const notesStorageKey = computed(
  () => `staija_tutor_notes_${props.lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
);

const folioStorageKey = computed(
  () => `staija_tutor_board_${props.lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
);

const activeNode = computed<ConceptNode | null>(
  () => nodes.value.find((n) => n.id === activeNodeId.value) ?? null,
);

const parentOfActive = computed<ConceptNode | null>(() => {
  const parentId = activeNode.value?.parentId;
  return parentId ? (nodes.value.find((n) => n.id === parentId) ?? null) : null;
});

const childNodesOfActive = computed<ConceptNode[]>(() => {
  if (!activeNode.value) return [];
  return nodes.value.filter((n) => n.parentId === activeNode.value?.id);
});

const reframeLenses = computed(() => {
  if (!activeNode.value) return LENSES;
  return LENSES.filter((l) => l.id !== activeNode.value?.lens);
});

function toggleExpanded() {
  isExpanded.value = !isExpanded.value;
  emit('expanded-change', isExpanded.value);
}

// Matches the opening of a lens prompt, current or from older sessions in History.
const LENS_PROMPT_START =
  /^(Explain|Draw|Help me work through|Give me|Go deeper|Test me|Illuminate|Create a clear visual|Guide me|Derive|Ask me Socratic|Challenge my|Represent)\b/i;

function distillConceptTitle(rawQuestion: string, fallbackLens: SankoreLens): string {
  // Drop a hidden mode instruction such as "[Deep Theory Mode] Please ...: ".
  let text = rawQuestion.replace(/^\[[^\]]*\][^:]*:\s*/, '').trim();
  // Lens prompts quote their subject; use the quoted part as the title.
  const quoted = text.match(/["“]([^"”]+)["”]/);
  if (quoted && LENS_PROMPT_START.test(text)) text = quoted[1];
  const cleaned = text.replace(/^["'“”]+|["'“”]+$/g, '').trim();

  if (!cleaned) return lensById[fallbackLens].label;
  return cleaned.length > 90 ? `${cleaned.slice(0, 89)}…` : cleaned;
}

function loadSavedState() {
  try {
    const savedNotes = localStorage.getItem(notesStorageKey.value);
    if (savedNotes) studentNotes.value = savedNotes;

    const savedFolio = localStorage.getItem(folioStorageKey.value);
    if (savedFolio) folioPlates.value = JSON.parse(savedFolio);
  } catch (err) {
    console.warn('Failed to load local Sankore state:', err);
  }
}

function saveNotes() {
  try {
    localStorage.setItem(notesStorageKey.value, studentNotes.value);
  } catch (err) {
    console.warn('Failed to save notes:', err);
  }
}

function saveFolio() {
  try {
    localStorage.setItem(folioStorageKey.value, JSON.stringify(folioPlates.value));
  } catch (err) {
    console.warn('Failed to save folio locally:', err);
  }
}

async function saveNodeToFolio(node: ConceptNode) {
  const plateId = `folio-${Date.now()}`;
  const plateTitle = node.title || 'Saved answer';

  const plate: FolioPlate = {
    id: plateId,
    title: plateTitle,
    content: node.answer,
    createdAt: Date.now(),
  };

  folioPlates.value.unshift(plate);
  node.pinned = true;
  saveFolio();

  if (activeSessionId.value) {
    try {
      await saveTutorPage({
        sessionId: activeSessionId.value,
        pageId: plateId,
        title: plateTitle,
        kind: 'notes',
        content: node.answer,
      });
    } catch (err) {
      console.warn('Could not sync saved answer to cloud:', err);
    }
  }
}

function removeFolioPlate(plateId: string) {
  folioPlates.value = folioPlates.value.filter((c) => c.id !== plateId);
  saveFolio();
}

function resetSession() {
  nodes.value = [];
  activeNodeId.value = null;
  error.value = null;

  if (props.initialQuestionContext) {
    const reviewNode: ConceptNode = {
      id: 'quiz-origin',
      parentId: null,
      question: props.initialQuestionContext.questionText,
      title: distillConceptTitle(props.initialQuestionContext.questionText, 'socratic'),
      subject: distillConceptTitle(props.initialQuestionContext.questionText, 'socratic'),
      lens: 'socratic',
      answer: `Reviewing quiz question: **"${props.initialQuestionContext.questionText}"**.\n\nPick a way to go through it below, or ask your own question.`,
      suggestedFollowUps: [
        'Walk me through why my answer differed',
        'Show a visual breakdown of this concept',
      ],
      createdAt: Date.now(),
    };
    nodes.value = [reviewNode];
    activeNodeId.value = reviewNode.id;
  }
}

async function refreshSessions() {
  loadingSessions.value = true;
  try {
    pastSessions.value = await listTutorSessions({ limit: 15 });
  } catch (err) {
    console.warn('Could not load past Sankore sessions:', err);
  } finally {
    loadingSessions.value = false;
  }
}

async function loadSession(sessionId: string) {
  loading.value = true;
  error.value = null;
  try {
    const detail = await getTutorSession(sessionId);
    activeSessionId.value = detail.session.id;
    activeLens.value = detail.session.mode || 'standard';

    // Rebuild alternating user/assistant turns as a chain of answers
    const hydrated: ConceptNode[] = [];
    let pendingUserMsg: { id: string; content: string; createdAt: number } | null = null;
    for (const m of detail.messages) {
      if (m.role === 'user') {
        pendingUserMsg = { id: m.id, content: m.content, createdAt: m.createdAt };
      } else if (m.role === 'assistant') {
        const q = pendingUserMsg?.content ?? detail.session.lessonTitle ?? 'Question';
        const parentId = hydrated.length > 0 ? hydrated[hydrated.length - 1].id : null;
        const title = distillConceptTitle(q, activeLens.value);
        hydrated.push({
          id: m.id,
          parentId,
          question: q,
          title,
          subject: title,
          lens: activeLens.value,
          answer: m.content,
          suggestedFollowUps: m.suggestedFollowUps ?? [],
          createdAt: m.createdAt,
        });
        pendingUserMsg = null;
      }
    }

    nodes.value = hydrated;
    activeNodeId.value = hydrated.length > 0 ? hydrated[hydrated.length - 1].id : null;

    if (detail.pages && detail.pages.length > 0) {
      folioPlates.value = detail.pages.map((p) => {
        let cardContent = p.content;
        if (p.kind === 'mermaid' && !cardContent.includes('```mermaid')) {
          cardContent = `\`\`\`mermaid\n${cardContent}\n\`\`\``;
        } else if (p.kind === 'geometry' && !cardContent.includes('```geometry')) {
          cardContent = `\`\`\`geometry\n${cardContent}\n\`\`\``;
        }
        return {
          id: p.id,
          title: p.title,
          content: cardContent,
          createdAt: p.createdAt,
          annotations: p.annotations,
        };
      });
      saveFolio();
    }

    activeTab.value = 'studio';
    await scrollStageTop();
  } catch (err) {
    console.error('Could not load session:', err);
    error.value = 'Could not open that session. Try again.';
  } finally {
    loading.value = false;
  }
}

function startNewSession() {
  activeSessionId.value = null;
  resetSession();
  activeTab.value = 'studio';
}

async function handleDeleteSession(sessionId: string) {
  try {
    await deleteTutorSession(sessionId);
    pastSessions.value = pastSessions.value.filter((s) => s.id !== sessionId);
    if (activeSessionId.value === sessionId) {
      activeSessionId.value = null;
      resetSession();
    }
  } catch (err) {
    console.error('Failed to delete session:', err);
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) {
    emit('close');
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      loadSavedState();
      if (nodes.value.length === 0 && props.initialQuestionContext) {
        resetSession();
      }
      refreshSessions();
      if (typeof document !== 'undefined') {
        document.addEventListener('keydown', handleEscape);
      }
    } else if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', handleEscape);
    }
  },
  { immediate: true },
);

watch(
  () => props.probeRequest,
  (req) => {
    if (!req || !req.text.trim()) return;
    activeTab.value = 'studio';
    activeLens.value = req.lens;
    if (req.autoSend) {
      const passage = req.text.trim();
      const subject = distillConceptTitle(passage, req.lens);
      void launchInquiry({
        question: lensById[req.lens].quotePrompt(passage),
        displayTitle: subject,
        subject,
        lens: req.lens,
        parentId: activeNodeId.value,
      });
    } else {
      inputQuestion.value = `About "${req.text.trim()}": `;
      nextTick(() => {
        document.getElementById('tutor-question-input')?.focus();
      });
    }
    emit('probe-handled');
  },
);

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', handleEscape);
  }
});

async function scrollStageTop() {
  await nextTick();
  if (stageContainer.value) {
    stageContainer.value.scrollTop = 0;
  }
}

function launchLensFromOrigin(lensId: SankoreLens) {
  activeLens.value = lensId;
  const def = lensById[lensId];
  void launchInquiry({
    question: def.starterPrompt(props.lessonTitle),
    displayTitle: def.titleFor(props.lessonTitle),
    subject: props.lessonTitle,
    lens: lensId,
    parentId: null,
  });
}

function reframeActiveNode(lensId: SankoreLens) {
  if (!activeNode.value) return;
  activeLens.value = lensId;
  const def = lensById[lensId];
  const subject = activeNode.value.subject;
  void launchInquiry({
    question: def.reframePrompt(subject),
    displayTitle: def.titleFor(subject),
    subject,
    lens: lensId,
    parentId: activeNode.value.id,
  });
}

// A typed question gets the default "Explain it" style; the buttons pick any other style.
function submitCustomQuestion() {
  const raw = inputQuestion.value.trim();
  if (!raw || loading.value) return;
  inputQuestion.value = '';
  const title = distillConceptTitle(raw, 'standard');
  void launchInquiry({
    question: raw,
    displayTitle: title,
    subject: title,
    lens: 'standard',
    parentId: activeNodeId.value,
  });
}

function branchFromSuggestion(suggestion: string) {
  if (!suggestion.trim() || loading.value) return;
  const title = distillConceptTitle(suggestion, activeLens.value);
  void launchInquiry({
    question: suggestion,
    displayTitle: title,
    subject: title,
    lens: activeLens.value,
    parentId: activeNodeId.value,
  });
}

async function launchInquiry(opts: {
  question: string;
  displayTitle: string;
  subject: string;
  lens: SankoreLens;
  parentId: string | null;
}) {
  if (loading.value) return;

  activeTab.value = 'studio';
  error.value = null;

  const lensDef = lensById[opts.lens];
  const fullPrompt = `${lensDef.systemPrefix}${opts.question}`;

  // Send only the chain of answers this question follows from as history
  const branchHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  if (opts.parentId) {
    const byId = new Map(nodes.value.map((n) => [n.id, n]));
    const lineage: ConceptNode[] = [];
    let cur: ConceptNode | undefined = byId.get(opts.parentId);
    while (cur) {
      lineage.unshift(cur);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    for (const item of lineage) {
      if (item.id === 'quiz-origin') continue;
      branchHistory.push({ role: 'user', content: item.question });
      if (item.answer) branchHistory.push({ role: 'assistant', content: item.answer });
    }
  }

  const nodeId = `node-${Date.now()}`;
  const newNode: ConceptNode = {
    id: nodeId,
    parentId: opts.parentId,
    question: opts.question,
    title: opts.displayTitle,
    subject: opts.subject,
    lens: opts.lens,
    answer: '',
    suggestedFollowUps: [],
    createdAt: Date.now(),
  };

  nodes.value.push(newNode);
  activeNodeId.value = nodeId;
  await scrollStageTop();

  loading.value = true;
  try {
    const payload: AskLmsTutorPayload = {
      sessionId: activeSessionId.value || undefined,
      clientMessageId: nodeId,
      lessonTitle: props.lessonTitle,
      lessonBodyPlain: props.lessonBodyPlain,
      courseTitle: props.courseTitle,
      program: props.program,
      studentQuestion: fullPrompt,
      mode: opts.lens,
      chatHistory: branchHistory,
      questionContext: props.initialQuestionContext,
    };

    const result: AskLmsTutorResult = await askLmsTutorStream(
      payload,
      (event: TutorStreamEvent) => {
        if (event.type === 'message-start') {
          if (event.sessionId) activeSessionId.value = event.sessionId;
        } else if (event.type === 'text-delta') {
          newNode.answer += event.text;
        } else if (event.type === 'page-complete') {
          if (!folioPlates.value.some((c) => c.id === event.page.id)) {
            let cardContent = event.page.content;
            if (event.page.kind === 'mermaid' && !cardContent.includes('```mermaid')) {
              cardContent = `\`\`\`mermaid\n${cardContent}\n\`\`\``;
            } else if (event.page.kind === 'geometry' && !cardContent.includes('```geometry')) {
              cardContent = `\`\`\`geometry\n${cardContent}\n\`\`\``;
            }
            folioPlates.value.unshift({
              id: event.page.id,
              title: event.page.title,
              content: cardContent,
              createdAt: event.page.createdAt,
            });
            saveFolio();
          }
        } else if (event.type === 'suggestions') {
          newNode.suggestedFollowUps = event.items;
        } else if (event.type === 'done') {
          if (event.sessionId) activeSessionId.value = event.sessionId;
        }
      },
    );

    if (!newNode.answer && result.reply) {
      newNode.answer = result.reply;
      newNode.suggestedFollowUps = result.suggestedFollowUps;
    }
    if (result.sessionId) {
      activeSessionId.value = result.sessionId;
    }
  } catch (err) {
    console.error('Sankore request error:', err);
    error.value = 'Could not reach Sankore right now. Check your connection and try again.';
  } finally {
    loading.value = false;
  }
}

function selectNode(id: string) {
  activeNodeId.value = id;
  void scrollStageTop();
}

function selectRootOrigin() {
  activeNodeId.value = null;
}

function goBack() {
  if (parentOfActive.value) selectNode(parentOfActive.value.id);
  else selectRootOrigin();
}

function parseContentBlocks(text: string) {
  const blocks: Array<{ type: 'text' | 'mermaid' | 'geometry'; content: string }> = [];
  const blockRegex = /```(mermaid|geometry|jsxgraph)\s*([\s\S]*?)\s*```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(text)) !== null) {
    const before = text.substring(lastIndex, match.index).trim();
    if (before) blocks.push({ type: 'text', content: before });
    const blockKind = match[1].toLowerCase() === 'mermaid' ? 'mermaid' : 'geometry';
    blocks.push({ type: blockKind, content: match[2].trim() });
    lastIndex = blockRegex.lastIndex;
  }

  const rest = text.substring(lastIndex).trim();
  if (rest) blocks.push({ type: 'text', content: rest });

  if (blocks.length === 1 && blocks[0].type === 'text') {
    const trimmed = text.trim();
    if (
      trimmed.startsWith('graph ') ||
      trimmed.startsWith('flowchart ') ||
      trimmed.startsWith('sequenceDiagram') ||
      trimmed.startsWith('classDiagram') ||
      trimmed.startsWith('stateDiagram') ||
      trimmed.startsWith('erDiagram')
    ) {
      return [{ type: 'mermaid', content: trimmed }];
    }
    if (trimmed.startsWith('{') && trimmed.includes('"elements"')) {
      return [{ type: 'geometry', content: trimmed }];
    }
  }

  return blocks;
}

function fmtTime(ms: number) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
</script>

<template>
  <Transition name="sankore-pane">
    <div v-if="open" class="sankore-host" :class="{ 'is-expanded': isExpanded }">
      <div class="sankore-backdrop" aria-hidden="true" @click="emit('close')" />

      <aside role="complementary" aria-labelledby="sankore-title" class="sankore-pane">
        <header class="sankore-head">
          <svg
            class="sankore-flap-tip"
            viewBox="0 0 100 10"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 0H100L50 10Z" />
            <path class="tooling" d="M3 0L50 7.6L97 0" />
          </svg>
          <div class="sankore-brand-row">
            <div class="sankore-brand">
              <SankoreSigil :size="30" class="sankore-mark" />
              <h2 id="sankore-title" class="sankore-wordmark">Sankoré</h2>
            </div>

            <div class="sankore-controls">
              <button
                type="button"
                class="sankore-ctrl sankore-expand-btn"
                :title="isExpanded ? 'Make narrower' : 'Make wider'"
                :aria-label="isExpanded ? 'Make Sankoré narrower' : 'Make Sankoré wider'"
                @click="toggleExpanded"
              >
                <Icon :icon="isExpanded ? 'lucide:minimize-2' : 'lucide:maximize-2'" width="14" />
              </button>
              <button
                type="button"
                class="sankore-ctrl"
                aria-label="Close Sankoré"
                @click="emit('close')"
              >
                <Icon icon="lucide:x" width="15" />
              </button>
            </div>
          </div>

          <div role="tablist" aria-label="Sankoré views" class="sankore-nav">
            <button
              id="tutor-tab-chat"
              type="button"
              role="tab"
              :aria-selected="activeTab === 'studio'"
              class="sankore-tab"
              :class="{ 'is-active': activeTab === 'studio' }"
              @click="activeTab = 'studio'"
            >
              Answer
            </button>
            <button
              id="tutor-tab-whiteboard"
              type="button"
              role="tab"
              :aria-selected="activeTab === 'folio'"
              class="sankore-tab"
              :class="{ 'is-active': activeTab === 'folio' }"
              @click="activeTab = 'folio'"
            >
              Notes<span v-if="folioPlates.length > 0" class="sankore-count">{{
                folioPlates.length
              }}</span>
            </button>
            <button
              id="tutor-tab-history"
              type="button"
              role="tab"
              :aria-selected="activeTab === 'archive'"
              class="sankore-tab"
              :class="{ 'is-active': activeTab === 'archive' }"
              @click="
                activeTab = 'archive';
                refreshSessions();
              "
            >
              History
            </button>
          </div>
        </header>

        <div
          v-if="activeTab === 'studio'"
          role="tabpanel"
          aria-labelledby="tutor-tab-chat"
          class="sankore-body"
        >
          <div ref="stageContainer" class="sankore-scroll">
            <!-- Starting point: no answer open yet -->
            <div v-if="!activeNode" class="sankore-start">
              <p class="start-lead">
                Ask about <strong>{{ props.lessonTitle }}</strong>, or highlight any part of the
                lesson.
              </p>
              <ul class="way-list" aria-label="Ways to ask">
                <li v-for="lens in LENSES" :key="lens.id">
                  <button
                    type="button"
                    class="way-row"
                    :disabled="loading"
                    @click="launchLensFromOrigin(lens.id)"
                  >
                    <span class="way-label">{{ lens.label }}</span>
                    <span class="way-hint">{{ lens.hint }}</span>
                  </button>
                </li>
              </ul>
            </div>

            <article v-else class="concept-stage">
              <button type="button" class="stage-back" @click="goBack">
                <Icon icon="lucide:arrow-left" width="13" />
                Back
              </button>

              <div class="stage-head">
                <h3 class="stage-title">{{ activeNode.title }}</h3>
                <button
                  v-if="activeNode.answer"
                  type="button"
                  class="stage-save"
                  :disabled="activeNode.pinned"
                  @click="saveNodeToFolio(activeNode)"
                >
                  <Icon
                    :icon="activeNode.pinned ? 'lucide:check' : 'lucide:bookmark-plus'"
                    width="13"
                  />
                  {{ activeNode.pinned ? 'Saved' : 'Save to notes' }}
                </button>
              </div>

              <div v-if="loading && !activeNode.answer" class="stage-loading" role="status">
                <span class="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
                <span>Thinking…</span>
              </div>

              <div v-else class="stage-content">
                <div v-for="(block, bIdx) in parseContentBlocks(activeNode.answer)" :key="bIdx">
                  <MermaidViewer v-if="block.type === 'mermaid'" :code="block.content" />
                  <div v-else-if="block.type === 'geometry'" class="stage-plate">
                    <JsxGraphViewer :spec="block.content" />
                  </div>
                  <div v-else class="stage-prose" v-html="renderTutorMarkdown(block.content)" />
                </div>
              </div>

              <section v-if="activeNode.answer && !loading" class="stage-reframe">
                <h4 class="stage-section-label">Try another way</h4>
                <div class="style-row">
                  <button
                    v-for="lens in reframeLenses"
                    :key="lens.id"
                    type="button"
                    class="style-btn"
                    @click="reframeActiveNode(lens.id)"
                  >
                    {{ lens.label }}
                  </button>
                </div>
              </section>

              <section v-if="childNodesOfActive.length > 0" class="stage-branches">
                <h4 class="stage-section-label">Already asked</h4>
                <ul class="branch-list">
                  <li v-for="child in childNodesOfActive" :key="child.id">
                    <button type="button" class="branch-row" @click="selectNode(child.id)">
                      <span>{{ child.title }}</span>
                      <Icon icon="lucide:arrow-right" width="13" class="branch-arrow" />
                    </button>
                  </li>
                </ul>
              </section>

              <section
                v-if="activeNode.suggestedFollowUps.length > 0 && !loading"
                class="stage-branches"
              >
                <h4 class="stage-section-label">Ask next</h4>
                <ul class="branch-list">
                  <li v-for="item in activeNode.suggestedFollowUps" :key="item">
                    <button type="button" class="branch-row" @click="branchFromSuggestion(item)">
                      <span>{{ item }}</span>
                      <Icon icon="lucide:arrow-right" width="13" class="branch-arrow" />
                    </button>
                  </li>
                </ul>
              </section>
            </article>

            <div v-if="error" class="sankore-error" role="alert">
              {{ error }}
            </div>
          </div>

          <footer class="sankore-foot">
            <form class="sankore-prompt" @submit.prevent="submitCustomQuestion">
              <label for="tutor-question-input" class="sr-only">Ask Sankoré</label>
              <input
                id="tutor-question-input"
                v-model="inputQuestion"
                name="question"
                type="text"
                :placeholder="activeNode ? 'Ask a follow-up' : 'Ask about this lesson'"
                class="sankore-input"
                :disabled="loading"
              />
              <button
                type="submit"
                class="sankore-send"
                :disabled="!inputQuestion.trim() || loading"
                aria-label="Send question"
              >
                <Icon icon="lucide:corner-down-left" width="15" />
              </button>
            </form>
          </footer>
        </div>

        <!-- Notes: scratchpad and saved answers -->
        <div
          v-else-if="activeTab === 'folio'"
          role="tabpanel"
          aria-labelledby="tutor-tab-whiteboard"
          class="sankore-scroll folio-sheet"
        >
          <section class="folio-block">
            <div class="folio-bar">
              <label for="tutor-study-notes" class="folio-label">Your notes</label>
              <span class="lms-meta">Auto-saved</span>
            </div>
            <textarea
              id="tutor-study-notes"
              v-model="studentNotes"
              name="studyNotes"
              rows="6"
              placeholder="Write anything you want to remember"
              class="folio-pad"
              @input="saveNotes"
            />
          </section>

          <section class="folio-block">
            <div class="folio-bar">
              <h3 class="folio-label">Saved ({{ folioPlates.length }})</h3>
              <button
                v-if="folioPlates.length > 0"
                type="button"
                class="sankore-danger"
                @click="
                  folioPlates = [];
                  saveFolio();
                "
              >
                Clear
              </button>
            </div>

            <p v-if="folioPlates.length === 0" class="folio-empty">
              Answers you save show up here.
            </p>

            <div v-for="plate in folioPlates" :key="plate.id" class="folio-plate">
              <div class="folio-plate-head">
                <span class="folio-plate-title">{{ plate.title }}</span>
                <button
                  type="button"
                  class="sankore-ctrl"
                  title="Remove"
                  aria-label="Remove from saved answers"
                  @click="removeFolioPlate(plate.id)"
                >
                  <Icon icon="lucide:trash-2" width="13" />
                </button>
              </div>

              <div class="folio-plate-body">
                <div v-for="(block, bIdx) in parseContentBlocks(plate.content)" :key="bIdx">
                  <MermaidViewer v-if="block.type === 'mermaid'" :code="block.content" />
                  <JsxGraphViewer v-else-if="block.type === 'geometry'" :spec="block.content" />
                  <div v-else class="stage-prose" v-html="renderTutorMarkdown(block.content)" />
                </div>
              </div>

              <div
                v-if="plate.annotations && plate.annotations.length > 0"
                class="folio-annotations"
              >
                <span class="lms-meta">Mentor notes ({{ plate.annotations.length }})</span>
                <div v-for="ann in plate.annotations" :key="ann.id" class="folio-note">
                  <div class="folio-note-meta">
                    <strong>{{ ann.authorName }}</strong>
                    <span>{{ fmtTime(ann.createdAt) }}</span>
                  </div>
                  <p class="folio-note-text">{{ ann.content }}</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- History: past sessions -->
        <div v-else role="tabpanel" aria-labelledby="tutor-tab-history" class="sankore-scroll">
          <div class="folio-bar">
            <h3 class="folio-label">Past sessions</h3>
            <button type="button" class="sankore-new" @click="startNewSession">
              <Icon icon="lucide:plus" width="13" />
              New session
            </button>
          </div>

          <div v-if="loadingSessions" class="stage-loading" role="status">
            <span class="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>Loading…</span>
          </div>

          <p v-else-if="pastSessions.length === 0" class="folio-empty">No past sessions yet.</p>

          <ul v-else class="archive-list">
            <li
              v-for="s in pastSessions"
              :key="s.id"
              class="archive-item"
              :class="{ 'is-current': activeSessionId === s.id }"
            >
              <div class="archive-top">
                <button type="button" class="archive-open" @click="loadSession(s.id)">
                  {{ s.lessonTitle || 'Untitled session' }}
                </button>
                <span class="lms-meta">{{ new Date(s.updatedAt).toLocaleDateString() }}</span>
                <button
                  type="button"
                  class="sankore-ctrl"
                  title="Delete session"
                  aria-label="Delete session"
                  @click="handleDeleteSession(s.id)"
                >
                  <Icon icon="lucide:trash-2" width="12" />
                </button>
              </div>
              <p v-if="s.lastMessage" class="archive-preview">{{ s.lastMessage }}</p>
              <p class="lms-meta">
                {{ s.messageCount || 0 }} messages |
                {{ lensById[s.mode || 'standard']?.label ?? 'Explain it' }}
              </p>
            </li>
          </ul>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<style scoped>
/* Sankoré: tutor column beside the lesson */
.sankore-host {
  position: relative;
  /* Sit above the site's fixed Adire overlay so the leather stays solid. */
  z-index: 1;
  min-width: 0;
  /* Everything inside the drawer uses the Sankoré palette from lms.css. */
  --l-ground: var(--sk-ground);
  --l-elevated: var(--sk-raised);
  --color-paper: var(--sk-ground);
  --color-surface: var(--sk-raised);
  --color-ink: var(--sk-ink);
  --l-field: transparent;
  --l-placeholder: var(--sk-muted);
  --l-ink: var(--sk-ink);
  --l-prose: var(--sk-prose);
  --l-muted: var(--sk-muted);
  --l-line: var(--sk-line);
  --l-line-strong: var(--sk-line-strong);
  --l-accent: var(--sk-accent);
  --l-accent-text: var(--sk-accent-text);
}

.sankore-backdrop {
  display: none;
}

.sankore-pane {
  position: sticky;
  top: 4.75rem;
  height: calc(100svh - 6.25rem);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 0.6rem;
  /* Leather grain over the ground colour. */
  background:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 .9 0 0 0 0 .8 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E"),
    var(--sk-ground);
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.5),
    0 22px 48px rgba(8, 3, 20, 0.55);
  color: var(--l-ink);
}

/* Blind-tooled rule just inside the edge of the leather. */
.sankore-pane::before {
  content: '';
  position: absolute;
  inset: 5px;
  border: 1px solid rgba(247, 225, 212, 0.07);
  border-radius: 0.35rem;
  pointer-events: none;
}

@media (max-width: 1023px) {
  .sankore-host {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    justify-content: flex-end;
  }

  .sankore-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(10, 4, 24, 0.78);
    z-index: 0;
  }

  .sankore-pane {
    position: relative;
    z-index: 1;
    top: 0;
    height: 100svh;
    width: min(100vw, 29rem);
    border-radius: 0;
    box-shadow: -1px 0 0 rgba(0, 0, 0, 0.5);
  }

  .sankore-controls .sankore-expand-btn {
    display: none;
  }
}

/* Header: the wallet flap */
.sankore-head {
  position: relative;
  z-index: 2;
  flex-shrink: 0;
  padding: 1rem 1.25rem 0;
  background:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 .9 0 0 0 0 .8 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E"),
    var(--sk-flap);
  color: var(--sk-flap-ink);
  box-shadow: inset 0 0 0 1px rgba(255, 225, 205, 0.08);
  --l-accent: var(--sk-flap-ink);
}

.sankore-flap-tip {
  position: absolute;
  left: 0;
  top: calc(100% - 1px);
  width: 100%;
  height: 1.5rem;
  overflow: visible;
  filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.35));
}

.sankore-flap-tip path {
  fill: var(--sk-flap);
}

.sankore-flap-tip .tooling {
  fill: none;
  stroke: rgba(255, 225, 205, 0.3);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.sankore-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.sankore-brand {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-width: 0;
}

.sankore-mark {
  color: var(--sk-flap-ink);
}

.sankore-wordmark {
  margin: 0;
  font-family: var(--l-text);
  font-weight: 600;
  font-size: 1.35rem;
  letter-spacing: 0.01em;
  line-height: 1.05;
  color: var(--sk-flap-ink);
}

.sankore-controls {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.sankore-ctrl {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.9rem;
  height: 1.9rem;
  border: none;
  border-radius: 0.35rem;
  background: transparent;
  color: var(--sk-flap-muted);
  cursor: pointer;
  transition: color 0.15s ease;
}

.sankore-ctrl:hover {
  color: var(--sk-flap-ink);
}

.sankore-nav {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin-top: 0.8rem;
}

.sankore-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0 0 0.55rem;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--sk-flap-muted);
  font-family: var(--l-text);
  font-size: 0.86rem;
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease;
}

.sankore-tab:hover {
  color: var(--sk-flap-ink);
}

.sankore-tab.is-active {
  color: var(--sk-flap-ink);
  font-weight: 600;
  border-bottom-color: var(--sk-flap-ink);
}

.sankore-count {
  margin-left: 0.1rem;
  color: var(--sk-flap-muted);
  font-variant-numeric: tabular-nums;
}

/* Focus-visible only (no blue ring on mouse clicks) */
.sankore-pane button:focus-visible {
  outline: 2px solid var(--l-accent);
  outline-offset: 2px;
}

.sankore-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.sankore-body,
.folio-sheet,
.sankore-pane > .sankore-scroll {
  position: relative;
  z-index: 1;
}

.sankore-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2.4rem 1.25rem 1.25rem;
  /* Content scrolling up fades out before it reaches the flap's point. */
  mask-image: linear-gradient(to bottom, transparent 0, #000 2.1rem);
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

/* Starting point */
.sankore-start {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.start-lead {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.6;
  color: var(--l-prose);
}

.start-lead strong {
  color: var(--sk-accent-text);
  font-weight: 600;
}

.way-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--l-line);
}

.way-row {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
  padding: 0.8rem 0;
  border: none;
  border-bottom: 1px solid var(--l-line);
  background: transparent;
  text-align: left;
  font-family: var(--l-text);
  cursor: pointer;
}

.way-label {
  color: var(--l-ink);
  font-size: 0.95rem;
  font-weight: 600;
  transition: color 0.15s ease;
}

.way-hint {
  color: var(--l-muted);
  font-size: 0.82rem;
}

.way-row:hover:not(:disabled) .way-label {
  color: var(--sk-accent-text);
}

.way-row:disabled {
  opacity: 0.5;
  cursor: wait;
}

.style-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.style-btn {
  padding: 0.35rem 0.7rem;
  border: 1px solid var(--l-line-strong);
  border-radius: 0.3rem;
  background: transparent;
  color: var(--l-ink);
  font-family: var(--l-text);
  font-size: 0.84rem;
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease;
}

.style-btn:hover:not(:disabled) {
  color: var(--l-accent-text);
  border-color: var(--l-accent);
}

.style-btn:disabled {
  opacity: 0.5;
  cursor: wait;
}

/* Answer view */
.concept-stage {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.stage-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--l-line);
}

.stage-back {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--l-muted);
  font-family: var(--l-text);
  font-size: 0.8rem;
  cursor: pointer;
}

.stage-back:hover {
  color: var(--l-ink);
}

.stage-title {
  margin: 0;
  font-family: var(--l-text);
  font-weight: 600;
  font-size: 1.2rem;
  line-height: 1.25;
  color: var(--sk-accent-text);
}

.stage-save {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
  margin-top: 0.2rem;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--l-muted);
  font-family: var(--l-text);
  font-size: 0.8rem;
  cursor: pointer;
  transition: color 0.15s ease;
}

.stage-save:hover:not(:disabled) {
  color: var(--sk-accent-text);
}

.stage-save:disabled {
  color: var(--l-muted);
  cursor: default;
}

.stage-loading {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  padding: 1rem 0;
  font-size: 0.86rem;
  color: var(--l-muted);
}

/* Shown only while waiting for the first words of an answer */
.thinking-dots {
  display: inline-flex;
  gap: 0.25rem;
}

.thinking-dots i {
  width: 0.35rem;
  height: 0.35rem;
  border-radius: 50%;
  background: var(--l-accent);
  animation: sankore-wait 1.2s ease-in-out infinite;
}

.thinking-dots i:nth-child(2) {
  animation-delay: 0.15s;
}

.thinking-dots i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes sankore-wait {
  0%,
  80%,
  100% {
    opacity: 0.3;
  }
  40% {
    opacity: 1;
  }
}

.stage-content {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

/* Diagrams take the drawer's earth palette (Mermaid inlines its own colors). */
.sankore-pane :deep(.mermaid-svg-wrapper svg .node :is(rect, polygon, circle, ellipse, path)) {
  fill: var(--sk-raised) !important;
  stroke: var(--sk-muted) !important;
}

.sankore-pane :deep(.mermaid-svg-wrapper svg :is(.flowchart-link, .edgePath path)) {
  stroke: var(--sk-muted) !important;
}

.sankore-pane :deep(.mermaid-svg-wrapper svg :is(marker path, .arrowheadPath)) {
  fill: var(--sk-muted) !important;
  stroke: var(--sk-muted) !important;
}

.sankore-pane
  :deep(.mermaid-svg-wrapper svg :is(.edgeLabel, .edgeLabel rect, .edgeLabel p, .labelBkg)) {
  background-color: var(--sk-ground) !important;
  fill: var(--sk-ground) !important;
}

.stage-plate {
  padding: 0.85rem;
  border: 1px solid var(--l-line);
  border-radius: 0.6rem;
  background: rgba(14, 6, 36, 0.65);
  overflow-x: auto;
}

.stage-prose {
  font-size: 0.94rem;
  line-height: 1.72;
  color: var(--l-prose);
  overflow-wrap: break-word;
}

.stage-prose :deep(:is(p, ul, ol, pre, blockquote, table, .katex-display)) {
  margin: 0 0 0.85em;
}

.stage-prose > :deep(:last-child) {
  margin-bottom: 0;
}

.stage-prose :deep(:is(h1, h2, h3, h4)) {
  margin: 1.1em 0 0.4em;
  font-family: var(--l-text);
  font-weight: 600;
  line-height: 1.3;
  color: var(--sk-ink);
}

.stage-prose > :deep(:is(h1, h2, h3, h4):first-child) {
  margin-top: 0;
}

.stage-prose :deep(:is(h1, h2)) {
  font-size: 1.05rem;
}

.stage-prose :deep(:is(h3, h4)) {
  font-size: 0.97rem;
}

.stage-prose :deep(:is(ul, ol)) {
  padding-left: 1.2rem;
}

.stage-prose :deep(ul) {
  list-style: disc;
}

.stage-prose :deep(ol) {
  list-style: decimal;
}

.stage-prose :deep(li) {
  margin-bottom: 0.3em;
}

.stage-prose :deep(li::marker) {
  color: var(--sk-muted);
}

/* Key terms in red ink, as in the manuscripts. */
.stage-prose :deep(strong) {
  color: var(--sk-accent-text);
  font-weight: 600;
}

.stage-prose :deep(code) {
  padding: 0.1rem 0.35rem;
  border-radius: 0.25rem;
  background: rgba(255, 255, 255, 0.08);
  color: var(--sk-ink);
  font-family: var(--l-mono);
  font-size: 0.84em;
}

.stage-prose :deep(pre) {
  overflow-x: auto;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--sk-line);
  border-radius: 0.45rem;
  background: var(--sk-raised);
  line-height: 1.55;
}

.stage-prose :deep(pre code) {
  padding: 0;
  background: none;
}

.stage-prose :deep(blockquote) {
  padding-left: 0.8rem;
  border-left: 2px solid var(--sk-line-strong);
  color: var(--sk-muted);
}

.stage-prose :deep(a) {
  color: var(--sk-accent-text);
  text-decoration: underline;
}

.stage-prose :deep(table) {
  display: block;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.stage-prose :deep(:is(th, td)) {
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--sk-line);
  text-align: left;
}

.stage-prose :deep(hr) {
  margin: 1em 0;
  border: 0;
  border-top: 1px solid var(--sk-line);
}

.stage-reframe,
.stage-branches {
  padding-top: 0.85rem;
  border-top: 1px solid var(--l-line);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.stage-section-label {
  margin: 0;
  font-family: var(--l-text);
  font-weight: 500;
  font-size: 0.82rem;
  color: var(--l-muted);
}

.branch-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.branch-row {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.55rem;
  padding: 0.55rem 0;
  border: none;
  border-bottom: 1px solid var(--l-line);
  background: transparent;
  color: var(--l-prose);
  font-size: 0.84rem;
  text-align: left;
  cursor: pointer;
  transition:
    color 0.15s ease,
    padding-left 0.15s ease;
}

.branch-row:hover {
  color: var(--l-accent-text);
  padding-left: 0.3rem;
}

.branch-arrow {
  opacity: 0.45;
}

.sankore-error {
  padding: 0.75rem 0.9rem;
  border: 1px solid rgba(255, 166, 179, 0.38);
  border-radius: 0.5rem;
  background: rgba(255, 100, 120, 0.1);
  color: #ffb8c3;
  font-size: 0.82rem;
}

/* Question input */
.sankore-foot {
  flex-shrink: 0;
  padding: 0.85rem 1.25rem 1.1rem;
  border-top: 1px solid var(--l-line);
}

.sankore-prompt {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.25rem 0.25rem 0.8rem;
  border: 1px solid var(--l-line-strong);
  border-radius: 0.45rem;
  background: var(--sk-raised);
  transition: border-color 0.15s ease;
}

.sankore-prompt:focus-within {
  border-color: var(--sk-accent);
}

.sankore-input {
  flex: 1;
  min-width: 0;
  padding: 0.45rem 0;
  border: none;
  background: transparent;
  color: var(--l-ink);
  font-family: inherit;
  font-size: 0.92rem;
}

.sankore-input::placeholder {
  color: var(--l-muted);
}

.sankore-input:focus {
  outline: none;
}

.sankore-send {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.1rem;
  height: 2.1rem;
  flex-shrink: 0;
  border: none;
  border-radius: 0.3rem;
  background: var(--sk-flap);
  color: var(--sk-flap-ink);
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.sankore-send:hover:not(:disabled) {
  background: var(--sk-accent);
}

.sankore-send:disabled {
  background: transparent;
  color: var(--l-muted);
  cursor: not-allowed;
}

/* Notes */

.folio-block {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.folio-bar {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.folio-label {
  margin: 0;
  font-family: var(--l-text);
  font-weight: 500;
  font-size: 0.84rem;
  color: var(--l-ink);
  font-variant-numeric: tabular-nums;
}

.folio-pad {
  width: 100%;
  padding: 0.5rem 0;
  border: none;
  border-bottom: 1px solid var(--l-line);
  background: transparent;
  color: var(--l-ink);
  font-family: var(--l-text);
  font-size: 0.9rem;
  line-height: 1.6;
  resize: vertical;
}

.folio-pad::placeholder {
  color: var(--l-muted);
}

.folio-pad:focus {
  outline: none;
  border-bottom-color: var(--l-accent);
}

.folio-empty {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.6;
  color: var(--l-muted);
}

.folio-plate {
  padding-top: 0.9rem;
  border-top: 1px solid var(--l-line);
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.folio-plate-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.folio-plate-title {
  flex: 1;
  min-width: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--l-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folio-plate-body {
  font-size: 0.86rem;
  line-height: 1.65;
  color: var(--l-prose);
}

.folio-annotations {
  padding-top: 0.65rem;
  border-top: 1px solid var(--l-line);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.folio-note {
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--l-line);
  border-radius: 0.45rem;
  background: rgba(255, 255, 255, 0.03);
}

.folio-note-meta {
  display: flex;
  justify-content: space-between;
  font-size: 0.74rem;
  color: var(--l-muted);
}

.folio-note-meta strong {
  color: var(--l-ink);
}

.folio-note-text {
  margin: 0.25rem 0 0;
  font-size: 0.82rem;
  color: var(--l-prose);
  white-space: pre-wrap;
}

.sankore-danger {
  border: none;
  background: transparent;
  color: var(--l-muted);
  font-family: var(--l-text);
  font-size: 0.8rem;
  cursor: pointer;
}

.sankore-danger:hover {
  color: var(--sk-accent-text);
}

.sankore-new {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--l-accent-text);
  font-family: var(--l-text);
  font-size: 0.82rem;
  cursor: pointer;
}

.sankore-new:hover {
  text-decoration: underline;
}

/* Archive */
.archive-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--l-line);
}

.archive-item {
  padding: 0.85rem 0;
  border-bottom: 1px solid var(--l-line);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.archive-item.is-current {
  border-bottom-color: var(--l-accent);
}

.archive-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.archive-open {
  flex: 1;
  min-width: 0;
  text-align: left;
  border: none;
  background: transparent;
  padding: 0;
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--l-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.archive-open:hover {
  color: var(--l-accent-text);
}

.archive-preview {
  margin: 0;
  font-size: 0.82rem;
  color: var(--l-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sankore-pane-enter-active,
.sankore-pane-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.sankore-pane-enter-from,
.sankore-pane-leave-to {
  opacity: 0;
  transform: translateX(10px);
}
</style>
