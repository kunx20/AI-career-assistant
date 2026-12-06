import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  closeMongoClient,
  ensureMongoIndexes,
  getMongoCollections,
  getMongoDb,
} from '../../src/db/mongo.ts';
import {
  mongoBuildUserContext,
  mongoClearChatMessages,
  mongoCountResumesByUser,
  mongoCreateActiveRoadmap,
  mongoCreateResume,
  mongoCreateResumeAnalysis,
  mongoCreateSkillGapAndSyncRole,
  mongoDeleteResumeCascade,
  mongoDeleteUserAccountCascade,
  mongoFillEmptyProfileFields,
  mongoGetLatestResumeAnalysis,
  mongoGetLatestSkillGap,
  mongoGetOrCreateUserWithProfile,
  mongoGetProfileByUserId,
  mongoGetResumeById,
  mongoInsertChatMessage,
  mongoListChatMessages,
  mongoListCompanies,
  mongoListCompaniesById,
  mongoListResumeAnalysesHistory,
  mongoListResumesByUser,
  mongoReplaceCompanySuggestions,
  mongoUpdateResume,
  mongoUpdateRoadmapItemStatus,
  mongoUpsertProfile,
} from '../../src/db/mongo-repo.ts';
import type { ResumeAnalysisReport, ResumeContent } from '../../src/lib/schemas.ts';

// Load local secrets safely without logging any credentials
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath, override: false });
}
dotenv.config({ override: false });

const HAS_MONGODB_URI = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
// Must remain <= 38 bytes (MongoDB Atlas database name limit)
const TEST_DB_NAME = 'ai_career_p4_test';

const sampleResumeContent: ResumeContent = {
  templateId: 'classic-executive',
  personal: {
    fullName: 'Priya Sharma',
    email: 'priya@example.com',
    phone: '+91 9876543210',
    location: 'Bengaluru, India',
    linkedin: 'https://linkedin.com/in/priyasharma',
    github: 'https://github.com/priyasharma',
    targetRole: 'Senior Backend Engineer',
  },
  summary: 'Backend engineer specializing in distributed Node.js and TypeScript systems.',
  education: [
    {
      degree: 'B.Tech Computer Science',
      institution: 'IIIT Bangalore',
      year: '2021',
      score: '8.9 CGPA',
    },
  ],
  skills: ['TypeScript', 'Node.js', 'MongoDB', 'Docker'],
  experience: [
    {
      company: 'Acme Cloud',
      role: 'Software Engineer',
      duration: '2021 - Present',
      bullets: ['Reduced API p99 latency by 42% through query optimization.'],
    },
  ],
  projects: [
    {
      name: 'Career Copilot',
      techStack: 'TypeScript, React, Express',
      description: 'Built an end-to-end resume & skill-gap guidance platform.',
      link: 'https://github.com/priyasharma/career-copilot',
    },
  ],
  achievements: ['AWS Solutions Architect Associate'],
};

const sampleAnalysisReport: ResumeAnalysisReport = {
  hasJobDescription: true,
  jdTitleOrSummary: 'Senior Backend Engineer — Distributed Systems',
  structure: ['Clear contact header and experience progression'],
  missingKeywords: ['Kubernetes', 'gRPC'],
  weakSections: [
    {
      section: 'Experience',
      issue: 'Add Kubernetes production deployment scale metrics.',
      priority: 'medium',
    },
  ],
  suggestions: ['Add system throughput metrics to project highlights'],
  rewrittenExamples: [
    {
      section: 'Experience',
      before: 'Worked on backend APIs',
      after: 'Optimized Node.js REST APIs to reduce p99 latency by 42%.',
    },
  ],
  missingSkills: ['Kubernetes'],
};

describe('MongoDB repository live Atlas integration suite (isolated temp DB)', { skip: !HAS_MONGODB_URI }, () => {
  let primaryUserId = 0;
  let secondaryUserId = 0;
  let createdResumeId = 0;
  let secondResumeId = 0;
  let firstRoadmapItemId = 0;

  before(async () => {
    // Drop any leftover from an interrupted prior run, then bootstrap indexes cleanly
    const db = await getMongoDb(TEST_DB_NAME);
    await db.dropDatabase();
    await ensureMongoIndexes({ force: true, dbName: TEST_DB_NAME });

    const cols = await getMongoCollections(TEST_DB_NAME);
    await cols.companies.insertMany([
      {
        id: 101,
        name: 'Stripe',
        industry: 'Fintech',
        location: 'Bengaluru, India',
        careerPageUrl: 'https://stripe.com/jobs',
        roles: ['Backend Engineer', 'Full Stack Engineer'],
      },
      {
        id: 102,
        name: 'Atlassian',
        industry: 'Developer Tools',
        location: 'Remote / Bengaluru',
        careerPageUrl: 'https://www.atlassian.com/company/careers',
        roles: ['Platform Engineer', 'Senior Backend Engineer'],
      },
      {
        id: 103,
        name: 'Razorpay',
        industry: 'Fintech',
        location: 'Mumbai, India',
        careerPageUrl: 'https://razorpay.com/jobs',
        roles: ['Site Reliability Engineer'],
      },
    ]);
  });

  after(async () => {
    try {
      const db = await getMongoDb(TEST_DB_NAME);
      await db.dropDatabase();
    } finally {
      await closeMongoClient();
    }
  });

  it('creates and idempotently syncs Firebase UID users with embedded profile', async () => {
    const first = await mongoGetOrCreateUserWithProfile(
      'firebase_uid_primary_001',
      'priya.old@example.com',
      'Priya Sharma',
      TEST_DB_NAME
    );
    assert.equal(first.isNew, true);
    assert.equal(typeof first.user.id, 'number');
    assert.equal(first.user.uid, 'firebase_uid_primary_001');
    assert.equal(first.profile.userId, first.user.id);
    assert.equal(first.profile.fullName, 'Priya Sharma');
    assert.equal('_id' in first.user, false);
    primaryUserId = first.user.id;

    // Repeat call with updated email updates email without duplicating user
    const second = await mongoGetOrCreateUserWithProfile(
      'firebase_uid_primary_001',
      'priya@example.com',
      'Ignored Name',
      TEST_DB_NAME
    );
    assert.equal(second.isNew, false);
    assert.equal(second.user.id, primaryUserId);
    assert.equal(second.user.email, 'priya@example.com');
    assert.equal(second.profile.fullName, 'Priya Sharma');

    // Create a second isolated user for cross-user ownership isolation checks
    const other = await mongoGetOrCreateUserWithProfile(
      'firebase_uid_secondary_002',
      'other@example.com',
      'Other Candidate',
      TEST_DB_NAME
    );
    secondaryUserId = other.user.id;
    assert.notEqual(secondaryUserId, primaryUserId);
  });

  it('reads, updates, and backfills empty profile fields without clobbering existing values', async () => {
    await mongoFillEmptyProfileFields(primaryUserId, sampleResumeContent, TEST_DB_NAME);
    const filled = await mongoGetProfileByUserId(primaryUserId, TEST_DB_NAME);
    assert.ok(filled);
    assert.equal(filled.fullName, 'Priya Sharma');
    assert.equal(filled.phone, '+91 9876543210');
    assert.equal(filled.targetRole, 'Senior Backend Engineer');
    assert.ok(filled.skills.includes('MongoDB'));

    const updated = await mongoUpsertProfile(
      primaryUserId,
      {
        fullName: 'Priya S.',
        phone: '+91 9000000000',
        education: 'B.Tech CS',
        skills: ['TypeScript', 'Node.js', 'MongoDB', 'System Design'],
        experience: '4 years distributed backend systems',
        linkedin: 'https://linkedin.com/in/priyasharma',
        github: 'https://github.com/priyasharma',
        targetRole: 'Staff Backend Engineer',
      },
      TEST_DB_NAME
    );
    assert.equal(updated.fullName, 'Priya S.');
    assert.equal(updated.targetRole, 'Staff Backend Engineer');
    assert.equal(updated.userId, primaryUserId);
  });

  it('lists and filters companies by q, industry, and location with sorted industries', async () => {
    const all = await mongoListCompanies({}, TEST_DB_NAME);
    assert.equal(all.total, 3);
    assert.deepEqual(all.industries, ['Developer Tools', 'Fintech']);
    assert.equal(all.companies[0].name, 'Atlassian');
    assert.equal('_id' in all.companies[0], false);

    const fintechInBlr = await mongoListCompanies(
      { industry: 'fintech', location: 'bengaluru' },
      TEST_DB_NAME
    );
    assert.equal(fintechInBlr.companies.length, 1);
    assert.equal(fintechInBlr.companies[0].name, 'Stripe');

    const byRoleQuery = await mongoListCompanies({ q: 'platform' }, TEST_DB_NAME);
    assert.equal(byRoleQuery.companies.length, 1);
    assert.equal(byRoleQuery.companies[0].name, 'Atlassian');

    const byId = await mongoListCompaniesById(TEST_DB_NAME);
    assert.deepEqual(
      byId.map((c) => c.id),
      [101, 102, 103]
    );
  });

  it('performs full resume CRUD with strict user ownership checks', async () => {
    const created = await mongoCreateResume(
      {
        userId: primaryUserId,
        title: 'Backend Resume v1',
        source: 'BUILT',
        content: sampleResumeContent,
      },
      TEST_DB_NAME
    );
    createdResumeId = created.id;
    assert.equal('_id' in created, false);
    assert.equal(created.title, 'Backend Resume v1');

    const second = await mongoCreateResume(
      {
        userId: primaryUserId,
        title: 'Backend Resume v2',
        source: 'UPLOADED',
        content: sampleResumeContent,
        fileUrl: 'resume-v2.pdf',
        extractedText: 'Sample extracted resume text',
      },
      TEST_DB_NAME
    );
    secondResumeId = second.id;

    assert.equal(await mongoCountResumesByUser(primaryUserId, TEST_DB_NAME), 2);
    const list = await mongoListResumesByUser(primaryUserId, TEST_DB_NAME);
    assert.equal(list.length, 2);
    assert.equal(list[0].id, secondResumeId); // newest first

    // Cross-user isolation: secondary user cannot read or update primary user's resume
    assert.equal(await mongoGetResumeById(createdResumeId, secondaryUserId, TEST_DB_NAME), null);
    assert.equal(
      await mongoUpdateResume(
        createdResumeId,
        secondaryUserId,
        { title: 'Hijacked', content: sampleResumeContent },
        TEST_DB_NAME
      ),
      null
    );

    const updated = await mongoUpdateResume(
      createdResumeId,
      primaryUserId,
      { title: 'Backend Resume v1 (Polished)', content: sampleResumeContent },
      TEST_DB_NAME
    );
    assert.ok(updated);
    assert.equal(updated.title, 'Backend Resume v1 (Polished)');
  });

  it('persists resume analyses and returns chronological score history', async () => {
    await mongoCreateResumeAnalysis(
      {
        resumeId: createdResumeId,
        userId: primaryUserId,
        atsScore: 76,
        report: { ...sampleAnalysisReport, hasJobDescription: false },
        modelName: 'gemini',
      },
      TEST_DB_NAME
    );
    const latest = await mongoCreateResumeAnalysis(
      {
        resumeId: createdResumeId,
        userId: primaryUserId,
        atsScore: 88,
        report: { ...sampleAnalysisReport, hasJobDescription: true },
        modelName: 'gemini',
      },
      TEST_DB_NAME
    );
    assert.equal('_id' in latest, false);

    const fetchedLatest = await mongoGetLatestResumeAnalysis(
      createdResumeId,
      primaryUserId,
      TEST_DB_NAME
    );
    assert.ok(fetchedLatest);
    assert.equal(fetchedLatest.atsScore, 88);

    const history = await mongoListResumeAnalysesHistory(
      createdResumeId,
      primaryUserId,
      15,
      TEST_DB_NAME
    );
    assert.equal(history.length, 2);
    assert.deepEqual(
      history.map((h) => h.atsScore),
      [76, 88]
    );
    assert.deepEqual(
      history.map((h) => h.hasJobDescription),
      [false, true]
    );
  });

  it('runs ACID transaction for skill-gap analysis + profile targetRole sync', async () => {
    const gap = await mongoCreateSkillGapAndSyncRole(
      {
        userId: primaryUserId,
        resumeId: createdResumeId,
        targetRole: 'Principal Distributed Systems Engineer',
        existingSkills: ['TypeScript', 'Node.js'],
        missingSkills: ['Kubernetes', 'Kafka'],
        recommendedSkills: ['OpenTelemetry'],
      },
      TEST_DB_NAME
    );
    assert.equal('_id' in gap, false);
    assert.equal(gap.resumeId, createdResumeId);

    const profile = await mongoGetProfileByUserId(primaryUserId, TEST_DB_NAME);
    assert.ok(profile);
    assert.equal(profile.targetRole, 'Principal Distributed Systems Engineer');

    const latestGap = await mongoGetLatestSkillGap(primaryUserId, TEST_DB_NAME);
    assert.ok(latestGap);
    assert.equal(latestGap.id, gap.id);
  });

  it('runs ACID transaction for resume cascade delete (deletes analyses, nullifies skill_gap.resumeId)', async () => {
    // Cross-user delete must fail safely without deleting anything
    const denied = await mongoDeleteResumeCascade(createdResumeId, secondaryUserId, TEST_DB_NAME);
    assert.equal(denied, false);

    const deleted = await mongoDeleteResumeCascade(createdResumeId, primaryUserId, TEST_DB_NAME);
    assert.equal(deleted, true);

    assert.equal(await mongoGetResumeById(createdResumeId, primaryUserId, TEST_DB_NAME), null);
    assert.equal(
      await mongoGetLatestResumeAnalysis(createdResumeId, primaryUserId, TEST_DB_NAME),
      null
    );

    const gapAfterDelete = await mongoGetLatestSkillGap(primaryUserId, TEST_DB_NAME);
    assert.ok(gapAfterDelete);
    assert.equal(gapAfterDelete.resumeId, null);
  });

  it('runs ACID transaction for roadmap archiving/creation and atomic embedded step updates', async () => {
    const roadmap1 = await mongoCreateActiveRoadmap(
      {
        userId: primaryUserId,
        skillGapId: null,
        targetRole: 'Senior Backend Engineer',
        items: [
          {
            phaseNumber: 1,
            phaseTitle: 'Foundations',
            itemOrder: 1,
            title: 'Kubernetes Fundamentals',
            description: 'Deploy pods and services on a local cluster.',
            status: 'NOT_STARTED',
            completedAt: null,
          },
          {
            phaseNumber: 1,
            phaseTitle: 'Foundations',
            itemOrder: 2,
            title: 'Kafka Streams',
            description: 'Build an event consumer with dead-letter queues.',
            status: 'NOT_STARTED',
            completedAt: null,
          },
        ],
      },
      TEST_DB_NAME
    );
    assert.equal('_id' in roadmap1, false);
    assert.equal(roadmap1.status, 'ACTIVE');
    assert.equal(roadmap1.items.length, 2);
    assert.equal(roadmap1.progress.percentage, 0);

    // Regenerate roadmap2 — must archive roadmap1 atomically
    const roadmap2 = await mongoCreateActiveRoadmap(
      {
        userId: primaryUserId,
        skillGapId: null,
        targetRole: 'Principal Distributed Systems Engineer',
        items: [
          {
            phaseNumber: 1,
            phaseTitle: 'Core Infrastructure',
            itemOrder: 1,
            title: 'Master Kubernetes Operators',
            description: 'Implement a custom controller.',
            status: 'NOT_STARTED',
            completedAt: null,
          },
          {
            phaseNumber: 2,
            phaseTitle: 'Observability',
            itemOrder: 1,
            title: 'OpenTelemetry Tracing',
            description: 'Instrument distributed traces across microservices.',
            status: 'NOT_STARTED',
            completedAt: null,
          },
        ],
      },
      TEST_DB_NAME
    );
    firstRoadmapItemId = roadmap2.items[0].id;

    const cols = await getMongoCollections(TEST_DB_NAME);
    const archivedDoc = await cols.roadmaps.findOne({ id: roadmap1.id });
    assert.equal(archivedDoc?.status, 'ARCHIVED');

    // Cross-user step update must be denied
    assert.equal(
      await mongoUpdateRoadmapItemStatus(secondaryUserId, firstRoadmapItemId, 'COMPLETED', TEST_DB_NAME),
      null
    );

    // Owner updates step -> 50% progress
    const stepResult = await mongoUpdateRoadmapItemStatus(
      primaryUserId,
      firstRoadmapItemId,
      'COMPLETED',
      TEST_DB_NAME
    );
    assert.ok(stepResult);
    assert.equal(stepResult.item.status, 'COMPLETED');
    assert.ok(stepResult.item.completedAt instanceof Date);
    assert.equal(stepResult.progress.completedItems, 1);
    assert.equal(stepResult.progress.totalItems, 2);
    assert.equal(stepResult.progress.percentage, 50);
  });

  it('persists chat history, replaces company suggestions via ACID tx, and builds unified context via $lookup', async () => {
    const m1 = await mongoInsertChatMessage(primaryUserId, 'USER', 'How should I prep?', TEST_DB_NAME);
    const m2 = await mongoInsertChatMessage(primaryUserId, 'ASSISTANT', 'Focus on system design.', TEST_DB_NAME);
    assert.equal('_id' in m1, false);
    assert.equal('_id' in m2, false);

    const msgs = await mongoListChatMessages(primaryUserId, TEST_DB_NAME);
    assert.deepEqual(
      msgs.map((m) => m.role),
      ['USER', 'ASSISTANT']
    );

    await mongoReplaceCompanySuggestions(
      primaryUserId,
      [
        { companyId: 101, reason: 'Strong backend fintech fit' },
        { companyId: 102, reason: 'Matches distributed systems trajectory' },
      ],
      TEST_DB_NAME
    );

    // Replace again with 1 suggestion to verify old suggestions are atomically removed
    await mongoReplaceCompanySuggestions(
      primaryUserId,
      [{ companyId: 102, reason: 'Top platform engineering match' }],
      TEST_DB_NAME
    );

    const ctx = await mongoBuildUserContext(primaryUserId, TEST_DB_NAME);
    assert.ok(ctx.profile);
    assert.equal(ctx.resumes.length, 1);
    assert.equal(ctx.latestResume?.id, secondResumeId);
    assert.ok(ctx.latestSkillGap);
    assert.ok(ctx.activeRoadmap);
    assert.equal(ctx.activeRoadmap.progress.percentage, 50);
    assert.equal(ctx.companySuggestions.length, 1);
    assert.equal(ctx.companySuggestions[0].company.name, 'Atlassian');
    assert.equal(ctx.companySuggestions[0].reason, 'Top platform engineering match');

    await mongoClearChatMessages(primaryUserId, TEST_DB_NAME);
    assert.equal((await mongoListChatMessages(primaryUserId, TEST_DB_NAME)).length, 0);
  });

  it('runs ACID transaction for full user account cascade deletion leaving zero orphan documents', async () => {
    await mongoInsertChatMessage(primaryUserId, 'USER', 'Goodbye!', TEST_DB_NAME);

    const deleted = await mongoDeleteUserAccountCascade(primaryUserId, TEST_DB_NAME);
    assert.equal(deleted, true);

    const cols = await getMongoCollections(TEST_DB_NAME);
    const [
      userCount,
      resumeCount,
      analysisCount,
      skillGapCount,
      roadmapCount,
      chatCount,
      suggestionCount,
      secondaryStillExists,
    ] = await Promise.all([
      cols.users.countDocuments({ id: primaryUserId }),
      cols.resumes.countDocuments({ userId: primaryUserId }),
      cols.resumeAnalyses.countDocuments({ userId: primaryUserId }),
      cols.skillGapAnalyses.countDocuments({ userId: primaryUserId }),
      cols.roadmaps.countDocuments({ userId: primaryUserId }),
      cols.chatMessages.countDocuments({ userId: primaryUserId }),
      cols.companySuggestions.countDocuments({ userId: primaryUserId }),
      cols.users.countDocuments({ id: secondaryUserId }),
    ]);

    assert.equal(userCount, 0);
    assert.equal(resumeCount, 0);
    assert.equal(analysisCount, 0);
    assert.equal(skillGapCount, 0);
    assert.equal(roadmapCount, 0);
    assert.equal(chatCount, 0);
    assert.equal(suggestionCount, 0);
    // Secondary user must remain completely untouched
    assert.equal(secondaryStillExists, 1);
  });
});
