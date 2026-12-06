import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREVIEW_MODE_STORAGE_KEY,
  PREVIEW_STATE_STORAGE_KEY,
  clearPreviewStorage,
  readPreviewModeFlag,
  readPreviewSnapshot,
  writePreviewModeFlag,
  writePreviewSnapshot,
  type StorageLike,
} from './preview-storage';
import { createInitialDemoContext, INITIAL_DEMO_CHAT } from './demo-data';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('preview mode flag round-trips cleanly and clears on reset', () => {
  const store = createMemoryStorage();
  assert.equal(readPreviewModeFlag(store), false);
  writePreviewModeFlag(true, store);
  assert.equal(readPreviewModeFlag(store), true);
  assert.equal(store.getItem(PREVIEW_MODE_STORAGE_KEY), '1');

  clearPreviewStorage(store);
  assert.equal(readPreviewModeFlag(store), false);
});

test('preview snapshot persists profile edits and analysis history across reload', () => {
  const store = createMemoryStorage();
  const demo = createInitialDemoContext([]);
  demo.profile!.fullName = 'Jordan Patel Persisted';

  const historyItem = {
    id: 777,
    atsScore: 93,
    createdAt: '2026-12-05T10:00:00.000Z',
    hasJobDescription: false,
    modelName: 'gemini-4-hydrogen',
  };

  writePreviewSnapshot(
    {
      context: { ...demo, analysisHistory: [historyItem] },
      chatMessages: INITIAL_DEMO_CHAT,
      selectedAnalysisResumeId: demo.latestResume?.id ?? null,
      selectedAnalysis: demo.latestAnalysis,
      analysisHistory: [historyItem],
      previewHistoryByResume: { [demo.latestResume!.id]: [historyItem] },
      customCompanies: [],
    },
    store
  );

  const restored = readPreviewSnapshot(store);
  assert.ok(restored);
  assert.equal(restored.context.profile?.fullName, 'Jordan Patel Persisted');
  assert.equal(restored.analysisHistory.length, 1);
  assert.equal(restored.analysisHistory[0].atsScore, 93);
  assert.equal(restored.context.analysisHistory?.length, 1);
});

test('readPreviewSnapshot recovers gracefully from malformed JSON', () => {
  const store = createMemoryStorage();
  store.setItem(PREVIEW_STATE_STORAGE_KEY, '{broken-json');
  assert.equal(readPreviewSnapshot(store), null);
});
