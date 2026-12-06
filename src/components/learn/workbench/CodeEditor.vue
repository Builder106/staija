<script setup lang="ts">
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

export type EditorLanguage =
  'python' | 'javascript' | 'typescript' | 'html' | 'css' | 'json' | 'plain';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    language?: EditorLanguage;
    readOnly?: boolean;
    minHeight?: string;
    ariaLabel?: string;
  }>(),
  {
    language: 'python',
    readOnly: false,
    minHeight: '260px',
    ariaLabel: 'Code editor',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'run'): void;
}>();

const hostEl = ref<HTMLDivElement | null>(null);
let view: EditorView | null = null;
const langCompartment = new Compartment();
const readOnlyCompartment = new Compartment();
let syncingFromProp = false;

function languageExtension(lang: EditorLanguage): Extension {
  switch (lang) {
    case 'python':
      return python();
    case 'javascript':
      return javascript();
    case 'typescript':
      return javascript({ typescript: true });
    case 'html':
      return html();
    case 'css':
      return css();
    case 'json':
      return json();
    default:
      return [];
  }
}

const deskTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#120829',
      color: '#fbf8ff',
      fontFamily: "var(--l-mono, 'JetBrains Mono', ui-monospace, monospace)",
      fontSize: '0.875rem',
      lineHeight: '1.6',
      borderRadius: '0.5rem',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: 'inherit',
    },
    '.cm-content': {
      padding: '0.85rem 0',
      caretColor: '#ffcf4a',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#ffcf4a',
      borderLeftWidth: '2px',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-gutters': {
      backgroundColor: '#0e0621',
      color: 'rgba(203, 191, 242, 0.45)',
      borderRight: '1px solid rgba(251, 248, 255, 0.09)',
      paddingRight: '0.25rem',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(183, 156, 255, 0.1)',
      color: '#fbf8ff',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(183, 156, 255, 0.06)',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(139, 85, 255, 0.32)',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(94, 219, 231, 0.2)',
      outline: '1px solid rgba(94, 219, 231, 0.45)',
    },
  },
  { dark: true },
);

const deskHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.moduleKeyword], color: '#c4a8ff' },
  { tag: [t.string, t.special(t.string)], color: '#ffcf4a' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#7be5ef' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#5edbe7' },
  { tag: [t.definition(t.variableName), t.className, t.typeName], color: '#e9d5ff' },
  {
    tag: [t.comment, t.lineComment, t.blockComment],
    color: 'rgba(203, 191, 242, 0.5)',
    fontStyle: 'italic',
  },
  { tag: [t.tagName], color: '#c4a8ff' },
  { tag: [t.attributeName], color: '#7be5ef' },
  { tag: [t.propertyName], color: '#dfd6ff' },
  { tag: [t.operator, t.punctuation], color: 'rgba(251, 248, 255, 0.72)' },
]);

onMounted(() => {
  if (!hostEl.value) return;
  const runBinding = keymap.of([
    {
      key: 'Mod-Enter',
      run: () => {
        emit('run');
        return true;
      },
    },
  ]);

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      basicSetup,
      deskTheme,
      syntaxHighlighting(deskHighlight),
      runBinding,
      langCompartment.of(languageExtension(props.language)),
      readOnlyCompartment.of([
        EditorState.readOnly.of(props.readOnly),
        EditorView.editable.of(!props.readOnly),
      ]),
      EditorView.contentAttributes.of({ 'aria-label': props.ariaLabel }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !syncingFromProp) {
          emit('update:modelValue', update.state.doc.toString());
        }
      }),
    ],
  });

  view = new EditorView({ state, parent: hostEl.value });
});

watch(
  () => props.modelValue,
  (next) => {
    if (!view) return;
    const current = view.state.doc.toString();
    if (next === current) return;
    syncingFromProp = true;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: next },
    });
    syncingFromProp = false;
  },
);

watch(
  () => props.language,
  (lang) => {
    if (!view) return;
    view.dispatch({
      effects: langCompartment.reconfigure(languageExtension(lang)),
    });
  },
);

watch(
  () => props.readOnly,
  (ro) => {
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartment.reconfigure([
        EditorState.readOnly.of(ro),
        EditorView.editable.of(!ro),
      ]),
    });
  },
);

onBeforeUnmount(() => {
  view?.destroy();
  view = null;
});
</script>

<template>
  <div ref="hostEl" class="cm-host" :style="{ '--cm-min-h': minHeight }" />
</template>

<style scoped>
.cm-host {
  border: 1px solid var(--l-line, rgba(251, 248, 255, 0.14));
  border-radius: 0.5rem;
  overflow: hidden;
  background: #120829;
}

.cm-host:focus-within {
  border-color: var(--l-accent, #b79cff);
}

.cm-host :deep(.cm-editor) {
  min-height: var(--cm-min-h, 260px);
  max-height: 540px;
}
</style>
