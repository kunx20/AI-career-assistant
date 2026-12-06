import type {
  ChatMessageRecord,
  CompanyRecord,
  ResumeAnalysisHistoryItem,
  ResumeAnalysisRecord,
  UserContextData,
} from '../types/career';

export const PREVIEW_MODE_STORAGE_KEY = 'ai-career-assistant-preview-mode';
export const PREVIEW_STATE_STORAGE_KEY = 'ai-career-assistant-preview-state';

export interface PreviewSessionSnapshot {
  context: UserContextData;
  chatMessages: ChatMessageRecord[];
  selectedAnalysisResumeId: number | null;
  selectedAnalysis: ResumeAnalysisRecord | null;
  analysisHistory: ResumeAnalysisHistoryItem[];
  previewHistoryByResume: Record<number, ResumeAnalysisHistoryItem[]>;
  customCompanies?: CompanyRecord[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readPreviewModeFlag(storage?: StorageLike | null): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    return store.getItem(PREVIEW_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writePreviewModeFlag(active: boolean, storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    if (active) {
      store.setItem(PREVIEW_MODE_STORAGE_KEY, '1');
    } else {
      store.removeItem(PREVIEW_MODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function readPreviewSnapshot(storage?: StorageLike | null): PreviewSessionSnapshot | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(PREVIEW_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PreviewSessionSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !parsed.context || !Array.isArray(parsed.context.resumes)) {
      return null;
    }
    return {
      context: parsed.context,
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
      selectedAnalysisResumeId:
        typeof parsed.selectedAnalysisResumeId === 'number' ? parsed.selectedAnalysisResumeId : null,
      selectedAnalysis: parsed.selectedAnalysis ?? null,
      analysisHistory: Array.isArray(parsed.analysisHistory) ? parsed.analysisHistory : [],
      previewHistoryByResume:
        parsed.previewHistoryByResume && typeof parsed.previewHistoryByResume === 'object'
          ? parsed.previewHistoryByResume
          : {},
      customCompanies: Array.isArray(parsed.customCompanies) ? parsed.customCompanies : [],
    };
  } catch {
    return null;
  }
}

export function writePreviewSnapshot(
  snapshot: PreviewSessionSnapshot,
  storage?: StorageLike | null
): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(PREVIEW_STATE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function clearPreviewStorage(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(PREVIEW_MODE_STORAGE_KEY);
    store.removeItem(PREVIEW_STATE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
