import { ref, type Ref } from 'vue';
import type { CodeLanguage, WorkbenchMode } from '../services/types';

export interface WorkbenchDraftData {
  mode: WorkbenchMode;
  language: CodeLanguage;
  code: string;
  cssCode: string;
  jsCode: string;
  diagramCode: string;
  geometrySpec: string;
  textContent: string;
  linkUrl: string;
  savedAt: number;
}

const STORAGE_PREFIX = 'staija.lms.workbench.v1:';

export function draftStorageKey(
  uid: string,
  enrollmentId: string,
  assignmentSlug: string,
): string {
  return `${STORAGE_PREFIX}${uid}:${enrollmentId}:${assignmentSlug}`;
}

export function useWorkbenchDraft(keyRef: Ref<string | null>) {
  const savedAt = ref<number | null>(null);
  let debounceTimer: number | null = null;

  function loadDraft(): WorkbenchDraftData | null {
    const key = keyRef.value;
    if (!key || typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<WorkbenchDraftData>;
      if (typeof parsed.savedAt === 'number') {
        savedAt.value = parsed.savedAt;
      }
      return parsed as WorkbenchDraftData;
    } catch {
      return null;
    }
  }

  function writeNow(data: Omit<WorkbenchDraftData, 'savedAt'>) {
    const key = keyRef.value;
    if (!key || typeof window === 'undefined') return;
    try {
      const now = Date.now();
      const payload: WorkbenchDraftData = { ...data, savedAt: now };
      window.localStorage.setItem(key, JSON.stringify(payload));
      savedAt.value = now;
    } catch {
      // Ignore quota / private-browsing storage errors.
    }
  }

  function scheduleSave(data: Omit<WorkbenchDraftData, 'savedAt'>, delayMs = 450) {
    if (typeof window === 'undefined') return;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      writeNow(data);
    }, delayMs);
  }

  function clearDraft() {
    if (debounceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    const key = keyRef.value;
    savedAt.value = null;
    if (!key || typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
  }

  return {
    savedAt,
    loadDraft,
    scheduleSave,
    clearDraft,
  };
}
