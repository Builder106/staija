<script setup lang="ts">
import { Icon } from '@iconify/vue';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { computed, defineEmits, defineProps, nextTick, onBeforeUnmount, ref, watch } from 'vue';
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
import UiButton from '../ui/UiButton.vue';
import JsxGraphViewer from './JsxGraphViewer.vue';
import MermaidViewer from './MermaidViewer.vue';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedFollowUps?: string[];
  pinned?: boolean;
}

interface WhiteboardCard {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  annotations?: TutorAnnotationDoc[];
}

const props = defineProps<{
  open: boolean;
  lessonTitle: string;
  lessonBodyPlain: string;
  courseTitle?: string;
  program?: string;
  initialQuestionContext?: {
    questionText: string;
    userAnswerText?: string;
    explanation?: string;
  };
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const activeTab = ref<'chat' | 'whiteboard' | 'history'>('chat');
const isExpanded = ref(false);
const activeMode = ref<'standard' | 'socratic' | 'deep' | 'diagram' | 'practice'>('standard');

const inputQuestion = ref('');
const loading = ref(false);
const error = ref<string | null>(null);
const messages = ref<Message[]>([]);
const whiteboardCards = ref<WhiteboardCard[]>([]);
const studentNotes = ref('');
const chatContainer = ref<HTMLElement | null>(null);

const activeSessionId = ref<string | null>(null);
const pastSessions = ref<TutorSessionRecord[]>([]);
const loadingSessions = ref(false);

const notesStorageKey = computed(
  () => `staija_tutor_notes_${props.lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
);

const whiteboardStorageKey = computed(
  () => `staija_tutor_board_${props.lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
);

function loadSavedState() {
  try {
    const savedNotes = localStorage.getItem(notesStorageKey.value);
    if (savedNotes) studentNotes.value = savedNotes;

    const savedBoard = localStorage.getItem(whiteboardStorageKey.value);
    if (savedBoard) whiteboardCards.value = JSON.parse(savedBoard);
  } catch (err) {
    console.warn('Failed to load local tutor state:', err);
  }
}

function saveNotes() {
  try {
    localStorage.setItem(notesStorageKey.value, studentNotes.value);
  } catch (err) {
    console.warn('Failed to save notes:', err);
  }
}

function saveWhiteboard() {
  try {
    localStorage.setItem(whiteboardStorageKey.value, JSON.stringify(whiteboardCards.value));
  } catch (err) {
    console.warn('Failed to save whiteboard locally:', err);
  }
}

async function pinToWhiteboard(msg: Message) {
  const cardId = `wb-${Date.now()}`;
  const firstLine =
    msg.content
      .split('\n')[0]
      .replace(/[#*`_]/g, '')
      .trim() || 'Concept Note';
  const cardTitle = firstLine.length > 50 ? `${firstLine.substring(0, 47)}...` : firstLine;

  const card: WhiteboardCard = {
    id: cardId,
    title: cardTitle,
    content: msg.content,
    createdAt: Date.now(),
  };

  whiteboardCards.value.unshift(card);
  msg.pinned = true;
  saveWhiteboard();

  if (activeSessionId.value) {
    try {
      await saveTutorPage({
        sessionId: activeSessionId.value,
        pageId: cardId,
        title: cardTitle,
        kind: 'notes',
        content: msg.content,
      });
    } catch (err) {
      console.warn('Could not sync whiteboard card to cloud:', err);
    }
  }
}

function removeWhiteboardCard(cardId: string) {
  whiteboardCards.value = whiteboardCards.value.filter((c) => c.id !== cardId);
  saveWhiteboard();
}

function resetChat() {
  let intro = `Hi there! I am your STAIJA AI STEM Tutor. I can help explain concepts in **${props.lessonTitle}**, answer questions, or generate visual concept maps.`;
  if (props.initialQuestionContext) {
    intro = `I can help you review this quiz question: **"${props.initialQuestionContext.questionText}"**. Ask me anything about it!`;
  }
  messages.value = [
    {
      id: 'intro',
      role: 'assistant',
      content: intro,
      suggestedFollowUps: [
        'Explain key concepts visually',
        'Plot an interactive STEM geometry diagram',
        'Give a real-world example',
        'What are common misconceptions here?',
      ],
    },
  ];
}

async function refreshSessions() {
  loadingSessions.value = true;
  try {
    const list = await listTutorSessions({ limit: 15 });
    pastSessions.value = list;
  } catch (err) {
    console.warn('Could not load past tutor sessions:', err);
  } finally {
    loadingSessions.value = false;
  }
}

async function loadSession(sessionId: string) {
  loading.value = true;
  try {
    const detail = await getTutorSession(sessionId);
    activeSessionId.value = detail.session.id;
    activeMode.value = detail.session.mode || 'standard';

    messages.value = detail.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      suggestedFollowUps: m.suggestedFollowUps,
    }));

    if (detail.pages && detail.pages.length > 0) {
      whiteboardCards.value = detail.pages.map((p) => {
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
      saveWhiteboard();
    }

    activeTab.value = 'chat';
    await scrollToBottom();
  } catch (err) {
    console.error('Could not load session:', err);
    error.value = 'Failed to load session details.';
  } finally {
    loading.value = false;
  }
}

async function startNewSession() {
  activeSessionId.value = null;
  resetChat();
  activeTab.value = 'chat';
}

async function handleDeleteSession(sessionId: string) {
  try {
    await deleteTutorSession(sessionId);
    pastSessions.value = pastSessions.value.filter((s) => s.id !== sessionId);
    if (activeSessionId.value === sessionId) {
      activeSessionId.value = null;
      resetChat();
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
      if (messages.value.length === 0) {
        resetChat();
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

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', handleEscape);
  }
});

async function scrollToBottom() {
  await nextTick();
  if (chatContainer.value) {
    chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
  }
}

async function sendQuestion(textToSend?: string) {
  let q = (textToSend || inputQuestion.value).trim();
  if (!q || loading.value) return;

  if (!textToSend) {
    if (activeMode.value === 'socratic') {
      q = `[Socratic Guiding Mode] Please guide me step-by-step with probing questions rather than giving away the answer directly: ${q}`;
    } else if (activeMode.value === 'deep') {
      q = `[Deep Theory Mode] Please explain this in rigorous depth with foundational STEM principles and mathematics: ${q}`;
    } else if (activeMode.value === 'diagram') {
      q = `[Visual Concept Mode] Please generate a clear Mermaid diagram or flowchart illustrating this concept: ${q}`;
    } else if (activeMode.value === 'practice') {
      q = `[Practice Exercise Mode] Please provide a short practice scenario or question to test my understanding: ${q}`;
    }
  }

  inputQuestion.value = '';
  error.value = null;

  const userMsgId = `user-${Date.now()}`;
  messages.value.push({
    id: userMsgId,
    role: 'user',
    content: q.replace(/^\[.*?\]\s*/, ''),
  });

  const assistantMsgId = `asst-${Date.now()}`;
  const assistantMessage: Message = {
    id: assistantMsgId,
    role: 'assistant',
    content: '',
    suggestedFollowUps: [],
  };
  messages.value.push(assistantMessage);

  await scrollToBottom();
  loading.value = true;

  try {
    const history = messages.value
      .filter((m) => m.id !== 'intro' && m.id !== assistantMsgId)
      .map((m) => ({ role: m.role, content: m.content }));

    const payload: AskLmsTutorPayload = {
      sessionId: activeSessionId.value || undefined,
      clientMessageId: userMsgId,
      lessonTitle: props.lessonTitle,
      lessonBodyPlain: props.lessonBodyPlain,
      courseTitle: props.courseTitle,
      program: props.program,
      studentQuestion: q,
      mode: activeMode.value,
      chatHistory: history,
      questionContext: props.initialQuestionContext,
    };

    const result: AskLmsTutorResult = await askLmsTutorStream(
      payload,
      (event: TutorStreamEvent) => {
        if (event.type === 'message-start') {
          if (event.sessionId) activeSessionId.value = event.sessionId;
        } else if (event.type === 'text-delta') {
          assistantMessage.content += event.text;
          scrollToBottom();
        } else if (event.type === 'page-complete') {
          if (!whiteboardCards.value.some((c) => c.id === event.page.id)) {
            let cardContent = event.page.content;
            if (event.page.kind === 'mermaid' && !cardContent.includes('```mermaid')) {
              cardContent = `\`\`\`mermaid\n${cardContent}\n\`\`\``;
            } else if (event.page.kind === 'geometry' && !cardContent.includes('```geometry')) {
              cardContent = `\`\`\`geometry\n${cardContent}\n\`\`\``;
            }
            whiteboardCards.value.unshift({
              id: event.page.id,
              title: event.page.title,
              content: cardContent,
              createdAt: event.page.createdAt,
            });
            saveWhiteboard();
          }
        } else if (event.type === 'suggestions') {
          assistantMessage.suggestedFollowUps = event.items;
        } else if (event.type === 'done') {
          if (event.sessionId) activeSessionId.value = event.sessionId;
        }
      },
    );

    if (!assistantMessage.content && result.reply) {
      assistantMessage.content = result.reply;
      assistantMessage.suggestedFollowUps = result.suggestedFollowUps;
    }
    if (result.sessionId) {
      activeSessionId.value = result.sessionId;
    }

    await scrollToBottom();
  } catch (err) {
    console.error('Tutor error:', err);
    error.value = 'Failed to fetch tutor response. Please check your network or try again.';
  } finally {
    loading.value = false;
  }
}

function parseContentBlocks(text: string) {
  const blocks: Array<{ type: 'text' | 'mermaid' | 'geometry'; content: string }> = [];

  const blockRegex = /```(mermaid|geometry|jsxgraph)\s*([\s\S]*?)\s*```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({
        type: 'text',
        content: text.substring(lastIndex, match.index),
      });
    }
    const blockKind = match[1].toLowerCase() === 'mermaid' ? 'mermaid' : 'geometry';
    blocks.push({
      type: blockKind,
      content: match[2].trim(),
    });
    lastIndex = blockRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    blocks.push({
      type: 'text',
      content: text.substring(lastIndex),
    });
  }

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

function formatFormattedText(text: string): string {
  if (!text) return '';

  let formatted = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
    try {
      return katex.renderToString(math.trim(), {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return math;
    }
  });

  formatted = formatted.replace(/\\\(([\s\S]*?)\\\)/g, (_, math) => {
    try {
      return katex.renderToString(math.trim(), {
        displayMode: false,
        throwOnError: false,
      });
    } catch {
      return math;
    }
  });

  formatted = formatted
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(
      /`([^`]+)`/g,
      '<code class="px-1 py-0.5 bg-ink/10 rounded text-brand-violet font-mono text-xs">$1</code>',
    )
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/^\* (.*$)/gim, '<li class="ml-4 list-disc">$1</li>');

  return formatted;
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

const pedagogicalModes = [
  { id: 'standard' as const, label: 'Standard' },
  { id: 'socratic' as const, label: 'Socratic' },
  { id: 'deep' as const, label: 'Deep Theory' },
  { id: 'diagram' as const, label: 'Visual Map' },
  { id: 'practice' as const, label: 'Practice' },
];
</script>

<template>
  <Teleport to="body">
    <!-- Backdrop Overlay -->
    <Transition
      enter-active-class="transition-opacity duration-300 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-200 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 bg-ink/30 backdrop-blur-xs"
        @click="emit('close')"
      />
    </Transition>

    <!-- Slide-over Drawer Panel -->
    <Transition
      enter-active-class="transition-transform duration-300 ease-out"
      enter-from-class="translate-x-full"
      enter-to-class="translate-x-0"
      leave-active-class="transition-transform duration-200 ease-in"
      leave-from-class="translate-x-0"
      leave-to-class="translate-x-full"
    >
      <aside
        v-if="open"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutor-drawer-title"
        class="brand-surface text-ink fixed right-0 top-0 bottom-0 w-full transition-all duration-300 bg-surface border-l hairline-ink z-50 shadow-2xl flex flex-col"
        :class="isExpanded ? 'max-w-3xl' : 'max-w-md'"
      >
        <!-- Top Header & Navigation -->
        <div class="border-b hairline-ink bg-paper shrink-0">
          <div class="px-4 py-3 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div
                class="w-8 h-8 rounded-xl bg-brand-violet/10 text-brand-violet flex items-center justify-center shrink-0"
              >
                <Icon icon="lucide:sparkles" width="18" />
              </div>
              <div class="min-w-0">
                <h2
                  id="tutor-drawer-title"
                  class="font-display text-sm font-semibold text-ink leading-tight truncate"
                >
                  STAIJA STEM Tutor
                </h2>
                <p class="text-xs text-ink/60 truncate">
                  {{ props.lessonTitle }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                class="p-2 rounded-xl text-ink/60 hover:text-ink hover:bg-ink/5 transition-colors hidden sm:inline-flex focus-ring-brand"
                :title="isExpanded ? 'Collapse drawer' : 'Expand drawer'"
                :aria-label="isExpanded ? 'Collapse drawer' : 'Expand drawer'"
                @click="isExpanded = !isExpanded"
              >
                <Icon :icon="isExpanded ? 'lucide:minimize-2' : 'lucide:maximize-2'" width="16" />
              </button>

              <button
                type="button"
                class="p-2 rounded-xl text-ink/60 hover:text-ink hover:bg-ink/5 transition-colors focus-ring-brand"
                aria-label="Close tutor drawer"
                @click="emit('close')"
              >
                <Icon icon="lucide:x" width="18" />
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Tutor workspace views"
            class="px-4 flex items-center gap-4 border-t border-ink/[0.06] dark:border-ink/[0.12]"
          >
            <button
              id="tutor-tab-chat"
              type="button"
              role="tab"
              :aria-selected="activeTab === 'chat'"
              class="py-2.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 focus-ring-brand"
              :class="
                activeTab === 'chat'
                  ? 'border-brand-violet text-ink font-semibold'
                  : 'border-transparent text-ink/60 hover:text-ink'
              "
              @click="activeTab = 'chat'"
            >
              <Icon icon="lucide:message-square" width="13" />
              Chat
            </button>
            <button
              id="tutor-tab-whiteboard"
              type="button"
              role="tab"
              :aria-selected="activeTab === 'whiteboard'"
              class="py-2.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 focus-ring-brand tabular-nums"
              :class="
                activeTab === 'whiteboard'
                  ? 'border-brand-violet text-ink font-semibold'
                  : 'border-transparent text-ink/60 hover:text-ink'
              "
              @click="activeTab = 'whiteboard'"
            >
              <Icon icon="lucide:layout-dashboard" width="13" />
              Whiteboard<template v-if="whiteboardCards.length > 0">
                ({{ whiteboardCards.length }})</template
              >
            </button>
            <button
              id="tutor-tab-history"
              type="button"
              role="tab"
              :aria-selected="activeTab === 'history'"
              class="py-2.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 focus-ring-brand"
              :class="
                activeTab === 'history'
                  ? 'border-brand-violet text-ink font-semibold'
                  : 'border-transparent text-ink/60 hover:text-ink'
              "
              @click="
                activeTab = 'history';
                refreshSessions();
              "
            >
              <Icon icon="lucide:history" width="13" />
              History
            </button>
          </div>
        </div>

        <!-- TAB 1: Conversational Chat Flow -->
        <div
          v-if="activeTab === 'chat'"
          role="tabpanel"
          aria-labelledby="tutor-tab-chat"
          class="flex-1 flex flex-col min-h-0"
        >
          <!-- Chat Container -->
          <div ref="chatContainer" class="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            <div
              v-for="(msg, idx) in messages"
              :key="msg.id"
              :class="[
                'flex flex-col max-w-[90%]',
                msg.role === 'user' ? 'self-end items-end' : 'self-start items-start',
              ]"
            >
              <div
                :class="[
                  'p-3.5 rounded-2xl text-sm leading-relaxed relative group',
                  msg.role === 'user'
                    ? 'bg-brand-violet text-white rounded-br-none'
                    : 'bg-paper border hairline-ink text-ink rounded-bl-none',
                ]"
              >
                <div v-for="(block, bIdx) in parseContentBlocks(msg.content)" :key="bIdx">
                  <MermaidViewer v-if="block.type === 'mermaid'" :code="block.content" />
                  <JsxGraphViewer v-else-if="block.type === 'geometry'" :spec="block.content" />
                  <div
                    v-else
                    class="whitespace-pre-wrap"
                    v-html="formatFormattedText(block.content)"
                  />
                </div>

                <!-- Pin to Whiteboard Action -->
                <div
                  v-if="msg.role === 'assistant' && idx > 0 && msg.content"
                  class="mt-3 pt-2 border-t hairline-ink flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    class="text-xs font-medium text-brand-violet hover:text-brand-violet/80 flex items-center gap-1 transition-colors focus-ring-brand"
                    :disabled="msg.pinned"
                    @click="pinToWhiteboard(msg)"
                  >
                    <Icon :icon="msg.pinned ? 'lucide:check' : 'lucide:pin'" width="13" />
                    {{ msg.pinned ? 'Pinned to Whiteboard' : 'Pin to Whiteboard' }}
                  </button>
                </div>
              </div>

              <!-- Suggested Follow-ups -->
              <div
                v-if="
                  msg.suggestedFollowUps &&
                  msg.suggestedFollowUps.length > 0 &&
                  idx === messages.length - 1
                "
                class="mt-3 flex flex-wrap gap-1.5"
              >
                <button
                  v-for="(suggestion, sIdx) in msg.suggestedFollowUps"
                  :key="sIdx"
                  type="button"
                  class="text-xs bg-brand-violet/10 text-brand-violet hover:bg-brand-violet/15 font-medium px-3 py-1.5 rounded-xl border border-brand-violet/20 transition-colors text-left focus-ring-brand"
                  :disabled="loading"
                  @click="sendQuestion(suggestion)"
                >
                  {{ suggestion }}
                </button>
              </div>
            </div>

            <!-- Loading indicator -->
            <div
              v-if="loading && (!messages.length || messages[messages.length - 1]?.role === 'user')"
              class="flex items-center gap-2 self-start bg-paper border hairline-ink px-3.5 py-2.5 rounded-2xl text-xs text-ink/60"
              role="status"
            >
              <Icon icon="lucide:loader-2" class="animate-spin text-brand-violet" width="16" />
              <span>Tutor is formulating response…</span>
            </div>

            <!-- Error message -->
            <div
              v-if="error"
              class="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200 text-xs"
              role="alert"
            >
              {{ error }}
            </div>
          </div>

          <!-- Pedagogical Modes Bar -->
          <div
            class="px-4 py-2 border-t hairline-ink bg-paper flex items-center gap-1.5 overflow-x-auto"
          >
            <span class="text-xs text-ink/60 font-medium shrink-0 mr-1">Mode</span>
            <button
              v-for="mode in pedagogicalModes"
              :key="mode.id"
              type="button"
              :aria-pressed="activeMode === mode.id"
              class="px-2.5 py-1 rounded-xl text-xs font-medium transition-colors whitespace-nowrap focus-ring-brand"
              :class="
                activeMode === mode.id
                  ? 'bg-brand-violet text-white'
                  : 'text-ink/65 hover:bg-ink/5 hover:text-ink'
              "
              @click="activeMode = mode.id"
            >
              {{ mode.label }}
            </button>
          </div>

          <!-- Input Bar -->
          <div class="p-3 border-t hairline-ink bg-paper">
            <form class="flex items-center gap-2" @submit.prevent="sendQuestion()">
              <label for="tutor-question-input" class="sr-only">Ask the AI STEM Tutor</label>
              <input
                id="tutor-question-input"
                v-model="inputQuestion"
                name="question"
                type="text"
                placeholder="Ask a question, request a derivation or diagram…"
                class="flex-1 min-h-11 text-sm bg-surface border hairline-ink rounded-xl px-3.5 py-2 text-ink focus:border-brand-violet focus-ring-brand"
                :disabled="loading"
              />
              <UiButton
                type="submit"
                variant="primary"
                :disabled="!inputQuestion.trim() || loading"
                aria-label="Send question"
                class="!px-3.5 !py-2.5"
              >
                <Icon icon="lucide:send" width="16" />
              </UiButton>
            </form>
          </div>
        </div>

        <!-- TAB 2: Interactive Structured Whiteboard -->
        <div
          v-else-if="activeTab === 'whiteboard'"
          role="tabpanel"
          aria-labelledby="tutor-tab-whiteboard"
          class="flex-1 overflow-y-auto p-4 flex flex-col gap-6"
        >
          <!-- Study Notes Area -->
          <div class="p-4 rounded-2xl border hairline-ink bg-paper flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <label
                for="tutor-study-notes"
                class="text-xs font-semibold text-ink flex items-center gap-1.5"
              >
                <Icon icon="lucide:book-open" width="14" class="text-brand-violet" />
                My lesson study notes
              </label>
              <span class="text-xs text-ink/50">Auto-saved</span>
            </div>
            <textarea
              id="tutor-study-notes"
              v-model="studentNotes"
              name="studyNotes"
              rows="4"
              placeholder="Take notes on key formulas, experimental designs, and derivations here…"
              class="w-full text-xs font-mono bg-surface border hairline-ink rounded-xl p-3 text-ink focus:border-brand-violet focus-ring-brand resize-y"
              @input="saveNotes"
            />
          </div>

          <!-- Pinned Concept Cards -->
          <div class="flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-semibold text-ink tabular-nums">
                Pinned whiteboard cards ({{ whiteboardCards.length }})
              </h3>
              <button
                v-if="whiteboardCards.length > 0"
                type="button"
                class="text-xs text-rose-700 dark:text-rose-300 hover:underline font-medium focus-ring-brand"
                @click="
                  whiteboardCards = [];
                  saveWhiteboard();
                "
              >
                Clear all
              </button>
            </div>

            <div
              v-if="whiteboardCards.length === 0"
              class="text-center py-10 border border-dashed hairline-ink rounded-2xl"
            >
              <Icon icon="lucide:layout-grid" width="28" class="text-ink/25 mx-auto mb-2" />
              <p class="text-xs text-ink/60">No cards pinned yet.</p>
              <p class="text-xs text-ink/50 mt-1">
                Click "Pin to Whiteboard" on any explanation or diagram in chat to keep it here.
              </p>
            </div>

            <div
              v-for="card in whiteboardCards"
              :key="card.id"
              class="p-4 rounded-2xl border hairline-ink bg-paper flex flex-col gap-3"
            >
              <div class="flex items-center justify-between border-b hairline-ink pb-2">
                <span class="text-xs font-semibold text-brand-violet truncate max-w-[260px]">
                  {{ card.title }}
                </span>
                <button
                  type="button"
                  class="text-ink/50 hover:text-rose-700 dark:hover:text-rose-300 p-1 rounded-lg transition-colors focus-ring-brand"
                  title="Remove from Whiteboard"
                  aria-label="Remove card from whiteboard"
                  @click="removeWhiteboardCard(card.id)"
                >
                  <Icon icon="lucide:trash-2" width="13" />
                </button>
              </div>

              <div class="text-xs leading-relaxed text-ink/90 flex flex-col gap-2">
                <div v-for="(block, bIdx) in parseContentBlocks(card.content)" :key="bIdx">
                  <MermaidViewer v-if="block.type === 'mermaid'" :code="block.content" />
                  <JsxGraphViewer v-else-if="block.type === 'geometry'" :spec="block.content" />
                  <div v-else v-html="formatFormattedText(block.content)" />
                </div>
              </div>

              <!-- Pinned Mentor Feedback -->
              <div
                v-if="card.annotations && card.annotations.length > 0"
                class="pt-3 border-t hairline-ink flex flex-col gap-2"
              >
                <div class="flex items-center gap-1.5 text-xs font-semibold text-brand-violet">
                  <Icon icon="lucide:message-square" width="13" />
                  <span>Mentor notes ({{ card.annotations.length }})</span>
                </div>
                <div
                  v-for="ann in card.annotations"
                  :key="ann.id"
                  class="p-2.5 rounded-xl bg-surface border border-brand-violet/20 flex flex-col gap-1 text-xs"
                >
                  <div class="flex items-center justify-between text-xs text-ink/60">
                    <span class="font-medium text-ink">{{ ann.authorName }}</span>
                    <span class="tabular-nums">{{ fmtTime(ann.createdAt) }}</span>
                  </div>
                  <p class="text-ink whitespace-pre-wrap m-0">{{ ann.content }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 3: Past Sessions History -->
        <div
          v-else
          role="tabpanel"
          aria-labelledby="tutor-tab-history"
          class="flex-1 overflow-y-auto p-4 flex flex-col gap-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <h3 class="text-sm font-semibold text-ink">Tutor session history</h3>
              <p class="text-xs text-ink/60">
                Select a past session to continue learning or review derivations.
              </p>
            </div>
            <UiButton variant="primary" @click="startNewSession">
              <Icon icon="lucide:plus" width="14" class="mr-1" />
              New chat
            </UiButton>
          </div>

          <div
            v-if="loadingSessions"
            class="py-12 flex justify-center items-center text-ink/60 text-xs"
            role="status"
          >
            <Icon icon="lucide:loader-2" class="animate-spin mr-2 text-brand-violet" width="18" />
            Loading sessions…
          </div>

          <div
            v-else-if="pastSessions.length === 0"
            class="text-center py-12 border border-dashed hairline-ink rounded-2xl"
          >
            <Icon icon="lucide:message-square-off" width="28" class="text-ink/25 mx-auto mb-2" />
            <p class="text-xs text-ink/65 font-medium">No past sessions found</p>
            <p class="text-xs text-ink/50 mt-1">
              Your future AI tutoring conversations will be archived here.
            </p>
          </div>

          <ul
            v-else
            class="divide-y divide-ink/[0.08] dark:divide-ink/[0.18] border-t border-b hairline-ink"
          >
            <li
              v-for="s in pastSessions"
              :key="s.id"
              class="py-3.5 px-2 flex flex-col gap-1.5 transition-colors hover:bg-ink/[0.03]"
              :class="activeSessionId === s.id ? 'wash-violet-6' : ''"
            >
              <div class="flex items-center justify-between gap-2">
                <button
                  type="button"
                  class="text-left text-xs font-semibold text-ink hover:text-brand-violet truncate flex-1 focus-ring-brand"
                  @click="loadSession(s.id)"
                >
                  {{ s.lessonTitle || 'General Session' }}
                </button>
                <div class="flex items-center gap-2 shrink-0">
                  <span class="font-mono text-xs text-ink/55 tabular-nums">
                    {{ new Date(s.updatedAt).toLocaleDateString() }}
                  </span>
                  <button
                    type="button"
                    class="text-ink/40 hover:text-rose-700 dark:hover:text-rose-300 p-1 rounded-lg transition-colors focus-ring-brand"
                    title="Delete Session"
                    aria-label="Delete session"
                    @click="handleDeleteSession(s.id)"
                  >
                    <Icon icon="lucide:trash-2" width="12" />
                  </button>
                </div>
              </div>

              <p v-if="s.lastMessage" class="text-xs text-ink/65 line-clamp-2">
                {{ s.lastMessage }}
              </p>

              <p class="font-mono text-xs text-ink/55 tabular-nums capitalize">
                {{ s.messageCount || 0 }} messages | {{ s.mode || 'standard' }}
              </p>
            </li>
          </ul>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>
