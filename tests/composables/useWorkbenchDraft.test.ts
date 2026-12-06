import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { draftStorageKey, useWorkbenchDraft } from '../../src/composables/useWorkbenchDraft';

describe('useWorkbenchDraft', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('builds a deterministic storage key scoped to user, enrollment, and assignment', () => {
    expect(draftStorageKey('u1', 'enr1', 'intro-py')).toBe(
      'staija.lms.workbench.v1:u1:enr1:intro-py',
    );
  });

  it('auto-saves after debounce, restores on load, and clears cleanly', () => {
    const key = ref<string | null>(draftStorageKey('u1', 'enr1', 'lab-1'));
    const draft = useWorkbenchDraft(key);

    expect(draft.loadDraft()).toBeNull();
    expect(draft.savedAt.value).toBeNull();

    draft.scheduleSave({
      mode: 'code',
      language: 'python',
      code: 'print(42)',
      cssCode: '',
      jsCode: '',
      diagramCode: '',
      geometrySpec: '',
      textContent: 'My notes',
      linkUrl: '',
    });

    // Not written before debounce elapses.
    expect(draft.loadDraft()).toBeNull();

    vi.advanceTimersByTime(500);

    const restored = draft.loadDraft();
    expect(restored).not.toBeNull();
    expect(restored?.code).toBe('print(42)');
    expect(restored?.language).toBe('python');
    expect(restored?.textContent).toBe('My notes');
    expect(draft.savedAt.value).toBeTypeOf('number');

    draft.clearDraft();
    expect(draft.loadDraft()).toBeNull();
    expect(draft.savedAt.value).toBeNull();
  });
});
