import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCounterTargets,
  transformAndValidateSnapshot,
  type MigrationSourceSnapshot,
} from './migration-transform.ts';
import type { ResumeAnalysisReport, ResumeContent } from './schemas.ts';

const baseResumeContent: ResumeContent = {
  templateId: 'classic-executive',
  personal: {
    fullName: 'Test Candidate',
    email: 'candidate@example.com',
    phone: '+91 9000000000',
    location: 'Bengaluru',
    linkedin: '',
    github: '',
    targetRole: 'Backend Engineer',
  },
  summary: 'Backend developer.',
  skills: ['TypeScript', 'PostgreSQL'],
  experience: [],
  projects: [],
  education: [],
  achievements: [],
};

const baseReport: ResumeAnalysisReport = {
  hasJobDescription: false,
  structure: ['Clean'],
  missingKeywords: [],
  weakSections: [],
  suggestions: [],
  rewrittenExamples: [],
  missingSkills: [],
};

function makeValidSnapshot(): MigrationSourceSnapshot {
  return {
    users: [
      { id: 1, uid: 'firebase_uid_1', email: 'u1@example.com', created_at: '2026-01-01T00:00:00.000Z' },
    ],
    profiles: [
      {
        id: 1,
        user_id: 1,
        full_name: 'Candidate One',
        phone: '',
        education: 'B.Tech',
        skills: ['TypeScript', 'MongoDB'],
        experience: '2 yrs',
        linkedin: '',
        github: '',
        target_role: 'Backend Engineer',
        updated_at: '2026-01-02T00:00:00.000Z',
      },
    ],
    companies: [
      {
        id: 10,
        name: 'Stripe',
        industry: 'Fintech',
        location: 'Bengaluru',
        career_page_url: 'https://stripe.com/jobs',
        roles: ['Backend Engineer'],
      },
    ],
    resumes: [
      {
        id: 3,
        user_id: 1,
        title: 'Main Resume',
        source: 'BUILT',
        content: baseResumeContent,
        file_url: null,
        extracted_text: null,
        created_at: '2026-01-03T00:00:00.000Z',
        updated_at: '2026-01-03T01:00:00.000Z',
      },
    ],
    resumeAnalyses: [
      {
        id: 5,
        resume_id: 3,
        user_id: 1,
        ats_score: 82,
        report: baseReport,
        model_name: 'gemini',
        created_at: '2026-01-04T00:00:00.000Z',
      },
    ],
    skillGapAnalyses: [
      {
        id: 2,
        user_id: 1,
        resume_id: 3,
        target_role: 'Backend Engineer',
        existing_skills: ['TypeScript'],
        missing_skills: ['Kubernetes'],
        recommended_skills: ['Docker'],
        created_at: '2026-01-05T00:00:00.000Z',
      },
    ],
    roadmaps: [
      {
        id: 7,
        user_id: 1,
        skill_gap_id: 2,
        status: 'ACTIVE',
        target_role: 'Backend Engineer',
        created_at: '2026-01-06T00:00:00.000Z',
      },
    ],
    roadmapItems: [
      {
        id: 22,
        roadmap_id: 7,
        phase_number: 2,
        phase_title: 'Phase 2',
        item_order: 1,
        title: 'Deploy K8s',
        description: 'Cluster deployment',
        status: 'NOT_STARTED',
        completed_at: null,
      },
      {
        id: 21,
        roadmap_id: 7,
        phase_number: 1,
        phase_title: 'Phase 1',
        item_order: 1,
        title: 'Learn Docker',
        description: 'Containers',
        status: 'COMPLETED',
        completed_at: '2026-01-07T00:00:00.000Z',
      },
    ],
    chatMessages: [],
    companySuggestions: [
      {
        id: 9,
        user_id: 1,
        company_id: 10,
        reason: 'Strong fintech backend fit',
        created_at: '2026-01-08T00:00:00.000Z',
      },
    ],
    sequenceLastValues: {
      users: 299,
      profiles: 293,
      chat_messages: 12,
    },
  };
}

test('transformAndValidateSnapshot embeds profiles and sorted roadmap_items while preserving all IDs and UIDs', () => {
  const result = transformAndValidateSnapshot(makeValidSnapshot());
  assert.equal(result.issues.length, 0);
  assert.equal(result.users.length, 1);
  assert.equal(result.users[0].id, 1);
  assert.equal(result.users[0].uid, 'firebase_uid_1');
  assert.equal(result.users[0].profile.id, 1);
  assert.ok(result.users[0].createdAt instanceof Date);

  assert.equal(result.roadmaps.length, 1);
  assert.deepEqual(
    result.roadmaps[0].items.map((i) => i.id),
    [21, 22]
  );
  assert.ok(result.roadmaps[0].items[0].completedAt instanceof Date);
  assert.equal(result.roadmaps[0].items[1].completedAt, null);

  assert.equal(result.counters.users, 299);
  assert.equal(result.counters.profiles, 293);
  assert.equal(result.counters.chat_messages, 12);
  assert.equal(result.counters.roadmap_items, 22);
  assert.equal(result.counters.companies, 10);
});

test('transformAndValidateSnapshot flags orphan references, duplicate UIDs, and ownership mismatches without silently dropping them', () => {
  const broken = makeValidSnapshot();
  broken.users.push({
    id: 2,
    uid: 'firebase_uid_1', // duplicate Firebase UID
    email: 'dup@example.com',
    created_at: '2026-01-09T00:00:00.000Z',
  });
  broken.roadmapItems.push({
    id: 99,
    roadmap_id: 9999, // orphan roadmap reference
    phase_number: 1,
    phase_title: 'Orphan',
    item_order: 1,
    title: 'Orphan Step',
    description: '',
    status: 'NOT_STARTED',
    completed_at: null,
  });
  broken.companySuggestions.push({
    id: 50,
    user_id: 1,
    company_id: 7777, // orphan company reference
    reason: 'Invalid company ref',
    created_at: '2026-01-09T00:00:00.000Z',
  });

  const result = transformAndValidateSnapshot(broken);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('DUPLICATE_FIREBASE_UID'));
  assert.ok(codes.includes('ORPHAN_ROADMAP_ITEM'));
  assert.ok(codes.includes('ORPHAN_COMPANY_REF'));
});

test('computeCounterTargets always preserves max(maxRowId, pgSequenceLastValue)', () => {
  const snap = makeValidSnapshot();
  snap.sequenceLastValues.resumes = 1; // lower than max row id 3
  snap.sequenceLastValues.users = 299; // higher than max row id 1
  const counters = computeCounterTargets(snap);
  assert.equal(counters.resumes, 3);
  assert.equal(counters.users, 299);
});
