import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeContextAnalysisHistory,
  shouldLoadCareerGuideHistory,
} from './workspace-hydration.ts';
import type { ResumeAnalysisRecord } from '../types/career.ts';

test('uses context history immediately and scopes full records to the active resume', () => {
  const report: ResumeAnalysisRecord['report'] = {
    structure: [],
    missingKeywords: [],
    weakSections: [],
    suggestions: [],
    rewrittenExamples: [],
    missingSkills: [],
  };
  const records: ResumeAnalysisRecord[] = [
    {
      id: 2,
      resumeId: 7,
      userId: 1,
      atsScore: 82,
      report: { ...report, hasJobDescription: true },
      modelName: 'model',
      createdAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 1,
      resumeId: 7,
      userId: 1,
      atsScore: 75,
      report: { ...report, hasJobDescription: false },
      modelName: 'model',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 3,
      resumeId: 8,
      userId: 1,
      atsScore: 91,
      report: { ...report, hasJobDescription: false },
      modelName: 'model',
      createdAt: '2026-01-03T00:00:00.000Z',
    },
  ];
  const history = normalizeContextAnalysisHistory(records, 7);

  assert.deepEqual(
    history.map(({ id, hasJobDescription }) => ({ id, hasJobDescription })),
    [
      { id: 1, hasJobDescription: false },
      { id: 2, hasJobDescription: true },
    ]
  );
});

test('preserves already-normalized history entries without resume metadata', () => {
  const history = normalizeContextAnalysisHistory(
    [
      {
        id: 1,
        atsScore: 90,
        createdAt: '2026-01-01T00:00:00.000Z',
        hasJobDescription: true,
        modelName: 'model',
      },
    ],
    7
  );

  assert.equal(history.length, 1);
  assert.equal(history[0].hasJobDescription, true);
});

test('requests chat history only for an authenticated, ready Career Guide workspace', () => {
  const base = {
    pathname: '/career-guide',
    isAuthenticated: true,
    workspaceReady: true,
    isPreviewMode: false,
  };

  assert.equal(shouldLoadCareerGuideHistory(base), true);
  assert.equal(shouldLoadCareerGuideHistory({ ...base, pathname: '/dashboard' }), false);
  assert.equal(shouldLoadCareerGuideHistory({ ...base, workspaceReady: false }), false);
  assert.equal(shouldLoadCareerGuideHistory({ ...base, isAuthenticated: false }), false);
  assert.equal(shouldLoadCareerGuideHistory({ ...base, isPreviewMode: true }), false);
});
