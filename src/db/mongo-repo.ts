import {
  allocateSequenceRange,
  getMongoCollections,
  getNextSequence,
  runInMongoTransaction,
} from './mongo.ts';
import {
  MONGO_COLLECTIONS,
  serializeEmbeddedProfile,
  stripMongoInternalId,
  type ChatMessageDoc,
  type CompanyDoc,
  type EmbeddedRoadmapItemDoc,
  type ResumeAnalysisDoc,
  type ResumeDoc,
  type RoadmapDoc,
  type SkillGapAnalysisDoc,
  type UserDoc,
} from './mongo-types.ts';
import { calculateRoadmapProgress } from '../lib/career-math.ts';
import { withTransientDbRetry } from '../lib/db-retry.ts';
import { measurePerformance } from '../../server/lib/performance-diagnostics.ts';
import type {
  ProfileUpdateInput,
  ResumeAnalysisReport,
  ResumeContent,
  RoadmapItemStatus,
} from '../lib/schemas.ts';

function sortRoadmapItems(items: EmbeddedRoadmapItemDoc[]): EmbeddedRoadmapItemDoc[] {
  return [...items].sort((a, b) =>
    a.phaseNumber !== b.phaseNumber
      ? a.phaseNumber - b.phaseNumber
      : a.itemOrder - b.itemOrder
  );
}

/**
 * Atomic Firebase UID -> MongoDB user + embedded profile sync.
 * Preserves Firebase UID verbatim as unique string; allocates numeric IDs atomically.
 */
export async function mongoGetOrCreateUserWithProfile(
  uid: string,
  email: string,
  displayName?: string,
  dbName?: string
) {
  return withTransientDbRetry(async () => {
    const { users } = await getMongoCollections(dbName);
    const existing = await users.findOne({ uid });

    if (existing) {
      let current = existing;
      if (existing.email !== email) {
        const updated = await users.findOneAndUpdate(
          { uid },
          { $set: { email } },
          { returnDocument: 'after' }
        );
        if (updated) current = updated;
      }
      return {
        user: {
          id: current.id,
          uid: current.uid,
          email: current.email,
          createdAt: current.createdAt,
        },
        profile: serializeEmbeddedProfile(current),
        isNew: false,
      };
    }

    const [userId, profileId] = await Promise.all([
      getNextSequence('users', undefined, dbName),
      getNextSequence('profiles', undefined, dbName),
    ]);
    const now = new Date();

    const upserted = await users.findOneAndUpdate(
      { uid },
      {
        $set: { email },
        $setOnInsert: {
          id: userId,
          uid,
          createdAt: now,
          profile: {
            id: profileId,
            fullName: displayName?.trim() || '',
            phone: '',
            education: '',
            skills: [],
            experience: '',
            linkedin: '',
            github: '',
            targetRole: '',
            updatedAt: now,
          },
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    if (!upserted) {
      throw new Error('Unable to initialize MongoDB user account.');
    }

    return {
      user: {
        id: upserted.id,
        uid: upserted.uid,
        email: upserted.email,
        createdAt: upserted.createdAt,
      },
      profile: serializeEmbeddedProfile(upserted),
      isNew: upserted.id === userId,
    };
  });
}

export async function mongoGetProfileByUserId(userId: number, dbName?: string) {
  return withTransientDbRetry(async () => {
    const { users } = await getMongoCollections(dbName);
    const user = await users.findOne({ id: userId });
    return user ? serializeEmbeddedProfile(user) : null;
  });
}

export async function mongoUpsertProfile(
  userId: number,
  data: ProfileUpdateInput,
  dbName?: string
) {
  return withTransientDbRetry(async () => {
    const { users } = await getMongoCollections(dbName);
    const now = new Date();
    const updated = await users.findOneAndUpdate(
      { id: userId },
      {
        $set: {
          'profile.fullName': data.fullName,
          'profile.phone': data.phone,
          'profile.education': data.education,
          'profile.skills': data.skills,
          'profile.experience': data.experience,
          'profile.linkedin': data.linkedin,
          'profile.github': data.github,
          'profile.targetRole': data.targetRole,
          'profile.updatedAt': now,
        },
      },
      { returnDocument: 'after' }
    );
    if (!updated) {
      throw new Error('User profile not found.');
    }
    return serializeEmbeddedProfile(updated);
  });
}

export async function mongoFillEmptyProfileFields(
  userId: number,
  content: ResumeContent,
  dbName?: string
) {
  const { users } = await getMongoCollections(dbName);
  const user = await users.findOne({ id: userId });
  if (!user) return;
  const existing = user.profile;

  const mergedSkills = Array.from(
    new Set([...(existing.skills || []), ...(content.skills || [])])
  ).slice(0, 50);

  const experienceSummary =
    existing.experience ||
    content.experience
      .map((e) => `${e.role} at ${e.company}${e.duration ? ` (${e.duration})` : ''}`)
      .join('; ');

  const educationSummary =
    existing.education ||
    content.education
      .map((ed) => `${ed.degree}, ${ed.institution}${ed.year ? ` (${ed.year})` : ''}`)
      .join('; ');

  await users.updateOne(
    { id: userId },
    {
      $set: {
        'profile.fullName': existing.fullName || content.personal.fullName,
        'profile.phone': existing.phone || content.personal.phone,
        'profile.linkedin': existing.linkedin || content.personal.linkedin,
        'profile.github': existing.github || content.personal.github,
        'profile.targetRole': existing.targetRole || content.personal.targetRole,
        'profile.education': educationSummary,
        'profile.experience': experienceSummary,
        'profile.skills': mergedSkills,
        'profile.updatedAt': new Date(),
      },
    }
  );
}

/**
 * Multi-document ACID transaction replicating PostgreSQL ON DELETE CASCADE
 * across all user-owned collections when a user deletes their account.
 */
export async function mongoDeleteUserAccountCascade(
  userId: number,
  dbName?: string
): Promise<boolean> {
  const cols = await getMongoCollections(dbName);
  return runInMongoTransaction(async (session) => {
    await cols.companySuggestions.deleteMany({ userId }, { session });
    await cols.chatMessages.deleteMany({ userId }, { session });
    await cols.roadmaps.deleteMany({ userId }, { session });
    await cols.skillGapAnalyses.deleteMany({ userId }, { session });
    await cols.resumeAnalyses.deleteMany({ userId }, { session });
    await cols.resumes.deleteMany({ userId }, { session });
    const res = await cols.users.deleteOne({ id: userId }, { session });
    return res.deletedCount > 0;
  });
}

// --- Companies ---

export async function mongoListCompanies(
  filters: { q?: string; industry?: string; location?: string } = {},
  dbName?: string
) {
  return withTransientDbRetry(async () => {
    const { companies } = await getMongoCollections(dbName);
    const docs = await companies.find({}).sort({ name: 1 }).toArray();
    const allCompanies = docs.map(stripMongoInternalId);

    const q = (filters.q ?? '').trim().toLowerCase();
    const industry = (filters.industry ?? '').trim().toLowerCase();
    const location = (filters.location ?? '').trim().toLowerCase();

    const filtered = allCompanies.filter((c) => {
      if (industry && industry !== 'all' && c.industry.toLowerCase() !== industry) {
        return false;
      }
      if (location && location !== 'all' && !c.location.toLowerCase().includes(location)) {
        return false;
      }
      if (q) {
        const hay = `${c.name} ${c.industry} ${c.location} ${c.roles.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const industries = Array.from(new Set(allCompanies.map((c) => c.industry))).sort();
    return { companies: filtered, industries, total: allCompanies.length };
  });
}

export async function mongoListCompaniesById(dbName?: string) {
  return withTransientDbRetry(async () => {
    const { companies } = await getMongoCollections(dbName);
    const docs = await companies.find({}).sort({ id: 1 }).toArray();
    return docs.map(stripMongoInternalId);
  });
}

// --- Resumes ---

export async function mongoCountResumesByUser(userId: number, dbName?: string): Promise<number> {
  const { resumes } = await getMongoCollections(dbName);
  return resumes.countDocuments({ userId });
}

export async function mongoCreateResume(
  input: {
    userId: number;
    title: string;
    source: 'BUILT' | 'UPLOADED';
    content: ResumeContent;
    fileUrl?: string | null;
    extractedText?: string | null;
  },
  dbName?: string
) {
  const { resumes } = await getMongoCollections(dbName);
  const id = await getNextSequence('resumes', undefined, dbName);
  const now = new Date();
  const doc: ResumeDoc = {
    id,
    userId: input.userId,
    title: input.title,
    source: input.source,
    content: input.content,
    fileUrl: input.fileUrl ?? null,
    extractedText: input.extractedText ?? null,
    createdAt: now,
    updatedAt: now,
  };
  await resumes.insertOne(doc);
  return stripMongoInternalId(doc);
}

export async function mongoListResumesByUser(userId: number, dbName?: string) {
  const { resumes } = await getMongoCollections(dbName);
  const docs = await resumes.find({ userId }).sort({ createdAt: -1, id: -1 }).toArray();
  return docs.map(stripMongoInternalId);
}

export async function mongoGetResumeById(
  resumeId: number,
  userId: number,
  dbName?: string
) {
  const { resumes } = await getMongoCollections(dbName);
  const doc = await resumes.findOne({ id: resumeId, userId });
  return doc ? stripMongoInternalId(doc) : null;
}

export async function mongoUpdateResume(
  resumeId: number,
  userId: number,
  patch: { title?: string; content: ResumeContent },
  dbName?: string
) {
  const { resumes } = await getMongoCollections(dbName);
  const updated = await resumes.findOneAndUpdate(
    { id: resumeId, userId },
    {
      $set: {
        ...(patch.title ? { title: patch.title } : {}),
        content: patch.content,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );
  return updated ? stripMongoInternalId(updated) : null;
}

/**
 * Multi-document ACID transaction replicating PostgreSQL ON DELETE CASCADE
 * for resume_analyses and ON DELETE SET NULL for skill_gap_analyses.resumeId.
 */
export async function mongoDeleteResumeCascade(
  resumeId: number,
  userId: number,
  dbName?: string
): Promise<boolean> {
  const cols = await getMongoCollections(dbName);
  return runInMongoTransaction(async (session) => {
    const del = await cols.resumes.deleteOne({ id: resumeId, userId }, { session });
    if (del.deletedCount === 0) {
      return false;
    }
    await cols.resumeAnalyses.deleteMany({ resumeId, userId }, { session });
    await cols.skillGapAnalyses.updateMany(
      { resumeId, userId },
      { $set: { resumeId: null } },
      { session }
    );
    return true;
  });
}

// --- Resume Analyses ---

export async function mongoCreateResumeAnalysis(
  input: {
    resumeId: number;
    userId: number;
    atsScore: number;
    report: ResumeAnalysisReport;
    modelName: string;
  },
  dbName?: string
) {
  const { resumeAnalyses } = await getMongoCollections(dbName);
  const id = await getNextSequence('resume_analyses', undefined, dbName);
  const doc: ResumeAnalysisDoc = {
    id,
    resumeId: input.resumeId,
    userId: input.userId,
    atsScore: input.atsScore,
    report: input.report,
    modelName: input.modelName,
    createdAt: new Date(),
  };
  await resumeAnalyses.insertOne(doc);
  return stripMongoInternalId(doc);
}

export async function mongoGetLatestResumeAnalysis(
  resumeId: number,
  userId: number,
  dbName?: string
) {
  const { resumeAnalyses } = await getMongoCollections(dbName);
  const docs = await resumeAnalyses
    .find({ resumeId, userId })
    .sort({ createdAt: -1, id: -1 })
    .limit(1)
    .toArray();
  return docs[0] ? stripMongoInternalId(docs[0]) : null;
}

export async function mongoListResumeAnalysesHistory(
  resumeId: number,
  userId: number,
  limit = 15,
  dbName?: string
) {
  const { resumeAnalyses } = await getMongoCollections(dbName);
  const recentRows = await resumeAnalyses
    .find(
      { resumeId, userId },
      {
        projection: {
          _id: 0,
          id: 1,
          atsScore: 1,
          createdAt: 1,
          modelName: 1,
          'report.hasJobDescription': 1,
        },
      }
    )
    .sort({ createdAt: -1, id: -1 })
    .limit(limit)
    .toArray();

  return recentRows.reverse().map((row) => ({
    id: row.id,
    atsScore: row.atsScore,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    hasJobDescription: Boolean(row.report?.hasJobDescription),
    modelName: row.modelName,
  }));
}

// --- Skill Gap Analyses ---

/**
 * Multi-document ACID transaction updating users.profile.targetRole and
 * inserting the new skill_gap_analyses record atomically.
 */
export async function mongoCreateSkillGapAndSyncRole(
  input: {
    userId: number;
    resumeId: number | null;
    targetRole: string;
    existingSkills: string[];
    missingSkills: string[];
    recommendedSkills: string[];
  },
  dbName?: string
) {
  const cols = await getMongoCollections(dbName);
  const id = await getNextSequence('skill_gap_analyses', undefined, dbName);
  const now = new Date();
  const doc: SkillGapAnalysisDoc = {
    id,
    userId: input.userId,
    resumeId: input.resumeId,
    targetRole: input.targetRole,
    existingSkills: input.existingSkills,
    missingSkills: input.missingSkills,
    recommendedSkills: input.recommendedSkills,
    createdAt: now,
  };

  await runInMongoTransaction(async (session) => {
    await cols.users.updateOne(
      { id: input.userId },
      {
        $set: {
          'profile.targetRole': input.targetRole,
          'profile.updatedAt': now,
        },
      },
      { session }
    );
    await cols.skillGapAnalyses.insertOne(doc, { session });
  });

  return stripMongoInternalId(doc);
}

export async function mongoGetLatestSkillGap(userId: number, dbName?: string) {
  const { skillGapAnalyses } = await getMongoCollections(dbName);
  const docs = await skillGapAnalyses
    .find({ userId })
    .sort({ createdAt: -1, id: -1 })
    .limit(1)
    .toArray();
  return docs[0] ? stripMongoInternalId(docs[0]) : null;
}

// --- Roadmaps (embeds bounded items[]) ---

/**
 * Multi-document ACID transaction archiving all prior ACTIVE roadmaps
 * and inserting the new ACTIVE roadmap with embedded items[] atomically.
 */
export async function mongoCreateActiveRoadmap(
  input: {
    userId: number;
    skillGapId: number | null;
    targetRole: string;
    items: Array<{
      phaseNumber: number;
      phaseTitle: string;
      itemOrder: number;
      title: string;
      description: string;
      status: RoadmapItemStatus;
      completedAt: Date | null;
    }>;
  },
  dbName?: string
) {
  const cols = await getMongoCollections(dbName);
  const roadmapId = await getNextSequence('roadmaps', undefined, dbName);
  const itemIds = await allocateSequenceRange('roadmap_items', input.items.length, undefined, dbName);
  const now = new Date();

  const embeddedItems: EmbeddedRoadmapItemDoc[] = sortRoadmapItems(
    input.items.map((step, idx) => ({
      id: itemIds[idx],
      roadmapId,
      phaseNumber: step.phaseNumber,
      phaseTitle: step.phaseTitle,
      itemOrder: step.itemOrder,
      title: step.title,
      description: step.description,
      status: step.status,
      completedAt: step.completedAt,
    }))
  );

  const roadmapDoc: RoadmapDoc = {
    id: roadmapId,
    userId: input.userId,
    skillGapId: input.skillGapId,
    status: 'ACTIVE',
    targetRole: input.targetRole,
    createdAt: now,
    items: embeddedItems,
  };

  await runInMongoTransaction(async (session) => {
    await cols.roadmaps.updateMany(
      { userId: input.userId, status: 'ACTIVE' },
      { $set: { status: 'ARCHIVED' } },
      { session }
    );
    await cols.roadmaps.insertOne(roadmapDoc, { session });
  });

  const progress = calculateRoadmapProgress(embeddedItems);
  return {
    ...stripMongoInternalId(roadmapDoc),
    progress,
  };
}

/**
 * Atomic single-document step status update inside roadmaps.items[]
 * (verifies ownership, updates step, and returns all sibling items in 1 DB op).
 */
export async function mongoUpdateRoadmapItemStatus(
  userId: number,
  itemId: number,
  status: RoadmapItemStatus,
  dbName?: string
) {
  const { roadmaps } = await getMongoCollections(dbName);
  const completedAt = status === 'COMPLETED' ? new Date() : null;

  const updatedRoadmap = await roadmaps.findOneAndUpdate(
    { userId, 'items.id': itemId },
    {
      $set: {
        'items.$.status': status,
        'items.$.completedAt': completedAt,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedRoadmap) {
    return null;
  }

  const orderedItems = sortRoadmapItems(updatedRoadmap.items);
  const updatedItem = orderedItems.find((item) => item.id === itemId);
  if (!updatedItem) {
    return null;
  }

  const progress = calculateRoadmapProgress(orderedItems);
  return { item: updatedItem, progress };
}

// --- Chat Messages ---

export async function mongoListChatMessages(userId: number, dbName?: string) {
  return withTransientDbRetry(async () => {
    const { chatMessages } = await getMongoCollections(dbName);
    const docs = await chatMessages.find({ userId }).sort({ createdAt: 1, id: 1 }).toArray();
    return docs.map(stripMongoInternalId);
  });
}

export async function mongoInsertChatMessage(
  userId: number,
  role: 'USER' | 'ASSISTANT',
  content: string,
  dbName?: string
) {
  const { chatMessages } = await getMongoCollections(dbName);
  const id = await getNextSequence('chat_messages', undefined, dbName);
  const doc: ChatMessageDoc = {
    id,
    userId,
    role,
    content,
    createdAt: new Date(),
  };
  await chatMessages.insertOne(doc);
  return stripMongoInternalId(doc);
}

export async function mongoClearChatMessages(userId: number, dbName?: string) {
  const { chatMessages } = await getMongoCollections(dbName);
  await chatMessages.deleteMany({ userId });
}

// --- Company Suggestions ---

/**
 * Multi-document ACID transaction replacing a user's company suggestions atomically.
 */
export async function mongoReplaceCompanySuggestions(
  userId: number,
  verified: Array<{ companyId: number; reason: string }>,
  dbName?: string
) {
  const cols = await getMongoCollections(dbName);
  const ids = await allocateSequenceRange('company_suggestions', verified.length, undefined, dbName);
  const now = new Date();

  await runInMongoTransaction(async (session) => {
    await cols.companySuggestions.deleteMany({ userId }, { session });
    if (verified.length > 0) {
      await cols.companySuggestions.insertMany(
        verified.map((s, idx) => ({
          id: ids[idx],
          userId,
          companyId: s.companyId,
          reason: s.reason,
          createdAt: now,
        })),
        { session }
      );
    }
  });
}

// --- Unified User Context Builder (MongoDB parity with Drizzle buildUserContext) ---

export async function mongoBuildUserContext(userId: number, dbName?: string) {
  return withTransientDbRetry(async () => {
    const cols = await measurePerformance('context.mongo.collection_setup', () =>
      getMongoCollections(dbName)
    );

    const [
      userDoc,
      resumeDocs,
      latestSkillGapDocs,
      activeRoadmapDocs,
      joinedSuggestions,
      recentUserAnalyses,
    ] = await measurePerformance('context.mongo.parallel_reads', () =>
      Promise.all([
        measurePerformance('context.mongo.user_profile_read', () =>
          cols.users.findOne({ id: userId })
        ),
        measurePerformance('context.mongo.resumes_read', () =>
          cols.resumes.find({ userId }).sort({ createdAt: -1, id: -1 }).toArray()
        ),
        measurePerformance('context.mongo.latest_skill_gap_read', () =>
          cols.skillGapAnalyses.find({ userId }).sort({ createdAt: -1, id: -1 }).limit(1).toArray()
        ),
        measurePerformance('context.mongo.active_roadmap_read', () =>
          cols.roadmaps
            .find({ userId, status: 'ACTIVE' })
            .sort({ createdAt: -1, id: -1 })
            .limit(1)
            .toArray()
        ),
        measurePerformance('context.mongo.company_suggestions_read', () =>
          cols.companySuggestions
            .aggregate<{
              id: number;
              companyId: number;
              reason: string;
              createdAt: Date;
              company: CompanyDoc;
            }>([
              { $match: { userId } },
              { $sort: { createdAt: -1, id: -1 } },
              {
                $lookup: {
                  from: MONGO_COLLECTIONS.companies,
                  localField: 'companyId',
                  foreignField: 'id',
                  as: 'companyArr',
                },
              },
              { $unwind: '$companyArr' },
              {
                $project: {
                  _id: 0,
                  id: 1,
                  companyId: 1,
                  reason: 1,
                  createdAt: 1,
                  company: {
                    id: '$companyArr.id',
                    name: '$companyArr.name',
                    industry: '$companyArr.industry',
                    location: '$companyArr.location',
                    careerPageUrl: '$companyArr.careerPageUrl',
                    roles: '$companyArr.roles',
                  },
                },
              },
            ])
            .toArray()
        ),
        measurePerformance('context.mongo.analysis_history_read', () =>
          cols.resumeAnalyses
            .find({ userId })
            .sort({ createdAt: -1, id: -1 })
            .limit(15)
            .toArray()
        ),
      ])
    );

    const userResumes = resumeDocs.map(stripMongoInternalId);
    const latestResume = userResumes[0] ?? null;

    const latestAnalysis = latestResume
      ? await measurePerformance('context.mongo.latest_resume_analysis_read', () =>
          mongoGetLatestResumeAnalysis(latestResume.id, userId, dbName)
        )
      : null;

    const activeRoadmapDoc = activeRoadmapDocs[0] ?? null;
    const orderedActiveItems = activeRoadmapDoc
      ? sortRoadmapItems(activeRoadmapDoc.items)
      : [];
    const roadmapProgress = calculateRoadmapProgress(orderedActiveItems);

    return {
      profile: userDoc ? serializeEmbeddedProfile(userDoc as UserDoc) : null,
      resumes: userResumes,
      latestResume,
      latestAnalysis,
      analysisHistory: recentUserAnalyses.reverse().map(stripMongoInternalId),
      latestSkillGap: latestSkillGapDocs[0]
        ? stripMongoInternalId(latestSkillGapDocs[0])
        : null,
      activeRoadmap: activeRoadmapDoc
        ? {
            id: activeRoadmapDoc.id,
            userId: activeRoadmapDoc.userId,
            skillGapId: activeRoadmapDoc.skillGapId,
            status: activeRoadmapDoc.status,
            targetRole: activeRoadmapDoc.targetRole,
            createdAt: activeRoadmapDoc.createdAt,
            items: orderedActiveItems,
            progress: roadmapProgress,
          }
        : null,
      companySuggestions: joinedSuggestions,
    };
  });
}
