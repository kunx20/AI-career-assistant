import { BSON } from 'mongodb';
import type {
  ChatMessageDoc,
  CompanyDoc,
  CompanySuggestionDoc,
  CounterSequenceName,
  EmbeddedProfileDoc,
  EmbeddedRoadmapItemDoc,
  ResumeAnalysisDoc,
  ResumeDoc,
  RoadmapDoc,
  SkillGapAnalysisDoc,
  UserDoc,
} from '../db/mongo-types.ts';
import type { ResumeAnalysisReport, ResumeContent, RoadmapItemStatus } from './schemas.ts';

/** Conservative safety threshold below MongoDB's hard 16 MiB BSON document limit. */
export const MONGO_MAX_BSON_BYTES = 16 * 1024 * 1024;
export const MONGO_WARN_BSON_BYTES = 12 * 1024 * 1024;

export interface PgUserRow {
  id: number;
  uid: string;
  email: string;
  created_at: Date | string;
}

export interface PgProfileRow {
  id: number;
  user_id: number;
  full_name: string;
  phone: string;
  education: string;
  skills: string[] | unknown;
  experience: string;
  linkedin: string;
  github: string;
  target_role: string;
  updated_at: Date | string;
}

export interface PgResumeRow {
  id: number;
  user_id: number;
  title: string;
  source: string;
  content: ResumeContent;
  file_url: string | null;
  extracted_text: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface PgResumeAnalysisRow {
  id: number;
  resume_id: number;
  user_id: number;
  ats_score: number;
  report: ResumeAnalysisReport;
  model_name: string;
  created_at: Date | string;
}

export interface PgSkillGapRow {
  id: number;
  user_id: number;
  resume_id: number | null;
  target_role: string;
  existing_skills: string[] | unknown;
  missing_skills: string[] | unknown;
  recommended_skills: string[] | unknown;
  created_at: Date | string;
}

export interface PgRoadmapRow {
  id: number;
  user_id: number;
  skill_gap_id: number | null;
  status: string;
  target_role: string;
  created_at: Date | string;
}

export interface PgRoadmapItemRow {
  id: number;
  roadmap_id: number;
  phase_number: number;
  phase_title: string;
  item_order: number;
  title: string;
  description: string;
  status: string;
  completed_at: Date | string | null;
}

export interface PgChatMessageRow {
  id: number;
  user_id: number;
  role: string;
  content: string;
  created_at: Date | string;
}

export interface PgCompanyRow {
  id: number;
  name: string;
  industry: string;
  location: string;
  career_page_url: string;
  roles: string[] | unknown;
}

export interface PgCompanySuggestionRow {
  id: number;
  user_id: number;
  company_id: number;
  reason: string;
  created_at: Date | string;
}

export interface MigrationSourceSnapshot {
  users: PgUserRow[];
  profiles: PgProfileRow[];
  resumes: PgResumeRow[];
  resumeAnalyses: PgResumeAnalysisRow[];
  skillGapAnalyses: PgSkillGapRow[];
  roadmaps: PgRoadmapRow[];
  roadmapItems: PgRoadmapItemRow[];
  chatMessages: PgChatMessageRow[];
  companies: PgCompanyRow[];
  companySuggestions: PgCompanySuggestionRow[];
  sequenceLastValues: Partial<Record<CounterSequenceName, number | null>>;
}

export interface MigrationIssue {
  collection: string;
  recordId: number | string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface TransformedMigrationDataset {
  companies: CompanyDoc[];
  users: UserDoc[];
  resumes: ResumeDoc[];
  resumeAnalyses: ResumeAnalysisDoc[];
  skillGapAnalyses: SkillGapAnalysisDoc[];
  roadmaps: RoadmapDoc[];
  chatMessages: ChatMessageDoc[];
  companySuggestions: CompanySuggestionDoc[];
  counters: Record<CounterSequenceName, number>;
  maxBsonBytesByCollection: Record<string, number>;
  issues: MigrationIssue[];
}

export function normalizeDate(value: Date | string | null | undefined, fieldLabel: string): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error(`Invalid Date instance for ${fieldLabel}`);
    }
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Unparseable timestamp string for ${fieldLabel}`);
    }
    return parsed;
  }
  throw new Error(`Missing required timestamp for ${fieldLabel}`);
}

export function normalizeNullableDate(
  value: Date | string | null | undefined,
  fieldLabel: string
): Date | null {
  if (value === null || value === undefined) return null;
  return normalizeDate(value, fieldLabel);
}

export function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item));
}

export function assertPositiveInt(value: unknown, fieldLabel: string): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new Error(`Expected positive safe integer for ${fieldLabel}`);
  }
  return num;
}

function trackBsonSize(
  collection: string,
  docId: number,
  doc: Record<string, unknown>,
  maxMap: Record<string, number>,
  issues: MigrationIssue[]
): void {
  const size = BSON.calculateObjectSize(doc);
  if (size > (maxMap[collection] ?? 0)) {
    maxMap[collection] = size;
  }
  if (size >= MONGO_MAX_BSON_BYTES) {
    issues.push({
      collection,
      recordId: docId,
      severity: 'error',
      code: 'BSON_LIMIT_EXCEEDED',
      message: `Document exceeds MongoDB 16 MiB BSON limit (${size} bytes).`,
    });
  } else if (size >= MONGO_WARN_BSON_BYTES) {
    issues.push({
      collection,
      recordId: docId,
      severity: 'warning',
      code: 'BSON_SIZE_HIGH',
      message: `Document exceeds 12 MiB warning threshold (${size} bytes).`,
    });
  }
}

export function computeCounterTargets(
  snapshot: MigrationSourceSnapshot
): Record<CounterSequenceName, number> {
  const maxOf = (rows: Array<{ id: number }>, seqKey: CounterSequenceName): number => {
    const maxRowId = rows.reduce((max, r) => (r.id > max ? r.id : max), 0);
    const pgSeq = snapshot.sequenceLastValues[seqKey] ?? 0;
    return Math.max(maxRowId, typeof pgSeq === 'number' && Number.isFinite(pgSeq) ? pgSeq : 0);
  };

  return {
    users: maxOf(snapshot.users, 'users'),
    profiles: maxOf(snapshot.profiles, 'profiles'),
    resumes: maxOf(snapshot.resumes, 'resumes'),
    resume_analyses: maxOf(snapshot.resumeAnalyses, 'resume_analyses'),
    skill_gap_analyses: maxOf(snapshot.skillGapAnalyses, 'skill_gap_analyses'),
    roadmaps: maxOf(snapshot.roadmaps, 'roadmaps'),
    roadmap_items: maxOf(snapshot.roadmapItems, 'roadmap_items'),
    chat_messages: maxOf(snapshot.chatMessages, 'chat_messages'),
    companies: maxOf(snapshot.companies, 'companies'),
    company_suggestions: maxOf(snapshot.companySuggestions, 'company_suggestions'),
  };
}

/**
 * Deterministically transforms and validates all 10 PostgreSQL tables into
 * the 8 MongoDB collections + sequence counters without exposing PII in issues.
 */
export function transformAndValidateSnapshot(
  snapshot: MigrationSourceSnapshot
): TransformedMigrationDataset {
  const issues: MigrationIssue[] = [];
  const maxBsonBytesByCollection: Record<string, number> = {
    companies: 0,
    users: 0,
    resumes: 0,
    resume_analyses: 0,
    skill_gap_analyses: 0,
    roadmaps: 0,
    chat_messages: 0,
    company_suggestions: 0,
  };

  // 1. Companies
  const companies: CompanyDoc[] = [];
  const companyIds = new Set<number>();
  const companyNames = new Set<string>();
  for (const row of snapshot.companies) {
    try {
      const id = assertPositiveInt(row.id, 'companies.id');
      if (companyIds.has(id)) {
        issues.push({
          collection: 'companies',
          recordId: id,
          severity: 'error',
          code: 'DUPLICATE_ID',
          message: `Duplicate company id ${id}.`,
        });
        continue;
      }
      const nameKey = String(row.name ?? '').trim();
      if (!nameKey || companyNames.has(nameKey)) {
        issues.push({
          collection: 'companies',
          recordId: id,
          severity: 'error',
          code: 'DUPLICATE_OR_EMPTY_COMPANY_NAME',
          message: `Duplicate or empty company name for id ${id}.`,
        });
        continue;
      }
      const doc: CompanyDoc = {
        id,
        name: nameKey,
        industry: String(row.industry ?? ''),
        location: String(row.location ?? ''),
        careerPageUrl: String(row.career_page_url ?? ''),
        roles: normalizeStringArray(row.roles),
      };
      companyIds.add(id);
      companyNames.add(nameKey);
      trackBsonSize('companies', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      companies.push(doc);
    } catch (err) {
      issues.push({
        collection: 'companies',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform company row.',
      });
    }
  }

  // 2. Users + Embedded Profiles
  const profilesByUserId = new Map<number, PgProfileRow>();
  const profileIds = new Set<number>();
  for (const p of snapshot.profiles) {
    const pid = assertPositiveInt(p.id, 'profiles.id');
    const uidNum = assertPositiveInt(p.user_id, 'profiles.user_id');
    if (profileIds.has(pid)) {
      issues.push({
        collection: 'users',
        recordId: pid,
        severity: 'error',
        code: 'DUPLICATE_PROFILE_ID',
        message: `Duplicate profile id ${pid}.`,
      });
      continue;
    }
    if (profilesByUserId.has(uidNum)) {
      issues.push({
        collection: 'users',
        recordId: pid,
        severity: 'error',
        code: 'DUPLICATE_PROFILE_USER_ID',
        message: `Multiple profiles found for user_id ${uidNum}.`,
      });
      continue;
    }
    profileIds.add(pid);
    profilesByUserId.set(uidNum, p);
  }

  const users: UserDoc[] = [];
  const userIds = new Set<number>();
  const firebaseUids = new Set<string>();
  for (const row of snapshot.users) {
    try {
      const id = assertPositiveInt(row.id, 'users.id');
      if (userIds.has(id)) {
        issues.push({
          collection: 'users',
          recordId: id,
          severity: 'error',
          code: 'DUPLICATE_ID',
          message: `Duplicate user id ${id}.`,
        });
        continue;
      }
      const uid = String(row.uid ?? '').trim();
      if (!uid) {
        issues.push({
          collection: 'users',
          recordId: id,
          severity: 'error',
          code: 'EMPTY_FIREBASE_UID',
          message: `Empty Firebase UID for user id ${id}.`,
        });
        continue;
      }
      if (firebaseUids.has(uid)) {
        issues.push({
          collection: 'users',
          recordId: id,
          severity: 'error',
          code: 'DUPLICATE_FIREBASE_UID',
          message: `Duplicate Firebase UID detected for user id ${id}.`,
        });
        continue;
      }
      const createdAt = normalizeDate(row.created_at, `users[${id}].created_at`);
      const matchedProfile = profilesByUserId.get(id);
      let embeddedProfile: EmbeddedProfileDoc;
      if (matchedProfile) {
        embeddedProfile = {
          id: assertPositiveInt(matchedProfile.id, `profiles[user=${id}].id`),
          fullName: String(matchedProfile.full_name ?? ''),
          phone: String(matchedProfile.phone ?? ''),
          education: String(matchedProfile.education ?? ''),
          skills: normalizeStringArray(matchedProfile.skills),
          experience: String(matchedProfile.experience ?? ''),
          linkedin: String(matchedProfile.linkedin ?? ''),
          github: String(matchedProfile.github ?? ''),
          targetRole: String(matchedProfile.target_role ?? ''),
          updatedAt: normalizeDate(matchedProfile.updated_at, `profiles[${matchedProfile.id}].updated_at`),
        };
      } else {
        issues.push({
          collection: 'users',
          recordId: id,
          severity: 'warning',
          code: 'MISSING_PROFILE_SYNTHESIZED',
          message: `User id ${id} had no matching profiles row; synthesized default empty embedded profile.`,
        });
        embeddedProfile = {
          id,
          fullName: '',
          phone: '',
          education: '',
          skills: [],
          experience: '',
          linkedin: '',
          github: '',
          targetRole: '',
          updatedAt: createdAt,
        };
      }

      const doc: UserDoc = {
        id,
        uid,
        email: String(row.email ?? ''),
        createdAt,
        profile: embeddedProfile,
      };
      userIds.add(id);
      firebaseUids.add(uid);
      trackBsonSize('users', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      users.push(doc);
    } catch (err) {
      issues.push({
        collection: 'users',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform user row.',
      });
    }
  }

  for (const [profileUserId, profileRow] of profilesByUserId.entries()) {
    if (!userIds.has(profileUserId)) {
      issues.push({
        collection: 'users',
        recordId: profileRow.id,
        severity: 'error',
        code: 'ORPHAN_PROFILE',
        message: `Profile id ${profileRow.id} references missing user_id ${profileUserId}.`,
      });
    }
  }

  // 3. Resumes
  const resumes: ResumeDoc[] = [];
  const resumeIds = new Set<number>();
  const resumeOwnerById = new Map<number, number>();
  for (const row of snapshot.resumes) {
    try {
      const id = assertPositiveInt(row.id, 'resumes.id');
      const userId = assertPositiveInt(row.user_id, 'resumes.user_id');
      if (resumeIds.has(id)) {
        issues.push({ collection: 'resumes', recordId: id, severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate resume id ${id}.` });
        continue;
      }
      if (!userIds.has(userId)) {
        issues.push({ collection: 'resumes', recordId: id, severity: 'error', code: 'ORPHAN_USER_REF', message: `Resume id ${id} references missing userId ${userId}.` });
        continue;
      }
      if (row.source !== 'BUILT' && row.source !== 'UPLOADED') {
        issues.push({ collection: 'resumes', recordId: id, severity: 'error', code: 'INVALID_ENUM', message: `Resume id ${id} has invalid source enum.` });
        continue;
      }
      const doc: ResumeDoc = {
        id,
        userId,
        title: String(row.title ?? 'Untitled Resume'),
        source: row.source,
        content: row.content,
        fileUrl: row.file_url ?? null,
        extractedText: row.extracted_text ?? null,
        createdAt: normalizeDate(row.created_at, `resumes[${id}].created_at`),
        updatedAt: normalizeDate(row.updated_at, `resumes[${id}].updated_at`),
      };
      resumeIds.add(id);
      resumeOwnerById.set(id, userId);
      trackBsonSize('resumes', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      resumes.push(doc);
    } catch (err) {
      issues.push({
        collection: 'resumes',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform resume row.',
      });
    }
  }

  // 4. Resume Analyses
  const resumeAnalyses: ResumeAnalysisDoc[] = [];
  const analysisIds = new Set<number>();
  for (const row of snapshot.resumeAnalyses) {
    try {
      const id = assertPositiveInt(row.id, 'resume_analyses.id');
      const resumeId = assertPositiveInt(row.resume_id, 'resume_analyses.resume_id');
      const userId = assertPositiveInt(row.user_id, 'resume_analyses.user_id');
      if (analysisIds.has(id)) {
        issues.push({ collection: 'resume_analyses', recordId: id, severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate resume_analysis id ${id}.` });
        continue;
      }
      if (!userIds.has(userId)) {
        issues.push({ collection: 'resume_analyses', recordId: id, severity: 'error', code: 'ORPHAN_USER_REF', message: `Resume analysis id ${id} references missing userId ${userId}.` });
        continue;
      }
      if (!resumeIds.has(resumeId)) {
        issues.push({ collection: 'resume_analyses', recordId: id, severity: 'error', code: 'ORPHAN_RESUME_REF', message: `Resume analysis id ${id} references missing resumeId ${resumeId}.` });
        continue;
      }
      if (resumeOwnerById.get(resumeId) !== userId) {
        issues.push({ collection: 'resume_analyses', recordId: id, severity: 'error', code: 'OWNERSHIP_MISMATCH', message: `Resume analysis id ${id} userId ${userId} does not match resume owner.` });
        continue;
      }
      const doc: ResumeAnalysisDoc = {
        id,
        resumeId,
        userId,
        atsScore: Number(row.ats_score),
        report: row.report,
        modelName: String(row.model_name ?? 'gemini-4-hydrogen'),
        createdAt: normalizeDate(row.created_at, `resume_analyses[${id}].created_at`),
      };
      analysisIds.add(id);
      trackBsonSize('resume_analyses', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      resumeAnalyses.push(doc);
    } catch (err) {
      issues.push({
        collection: 'resume_analyses',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform resume analysis row.',
      });
    }
  }

  // 5. Skill Gap Analyses
  const skillGapAnalyses: SkillGapAnalysisDoc[] = [];
  const skillGapIds = new Set<number>();
  for (const row of snapshot.skillGapAnalyses) {
    try {
      const id = assertPositiveInt(row.id, 'skill_gap_analyses.id');
      const userId = assertPositiveInt(row.user_id, 'skill_gap_analyses.user_id');
      const resumeId = row.resume_id === null || row.resume_id === undefined
        ? null
        : assertPositiveInt(row.resume_id, 'skill_gap_analyses.resume_id');
      if (skillGapIds.has(id)) {
        issues.push({ collection: 'skill_gap_analyses', recordId: id, severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate skill_gap_analysis id ${id}.` });
        continue;
      }
      if (!userIds.has(userId)) {
        issues.push({ collection: 'skill_gap_analyses', recordId: id, severity: 'error', code: 'ORPHAN_USER_REF', message: `Skill gap id ${id} references missing userId ${userId}.` });
        continue;
      }
      if (resumeId !== null && !resumeIds.has(resumeId)) {
        issues.push({ collection: 'skill_gap_analyses', recordId: id, severity: 'error', code: 'ORPHAN_RESUME_REF', message: `Skill gap id ${id} references missing resumeId ${resumeId}.` });
        continue;
      }
      const doc: SkillGapAnalysisDoc = {
        id,
        userId,
        resumeId,
        targetRole: String(row.target_role ?? ''),
        existingSkills: normalizeStringArray(row.existing_skills),
        missingSkills: normalizeStringArray(row.missing_skills),
        recommendedSkills: normalizeStringArray(row.recommended_skills),
        createdAt: normalizeDate(row.created_at, `skill_gap_analyses[${id}].created_at`),
      };
      skillGapIds.add(id);
      trackBsonSize('skill_gap_analyses', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      skillGapAnalyses.push(doc);
    } catch (err) {
      issues.push({
        collection: 'skill_gap_analyses',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform skill gap row.',
      });
    }
  }

  // 6. Roadmaps + Embedded Roadmap Items
  const itemsByRoadmapId = new Map<number, EmbeddedRoadmapItemDoc[]>();
  const roadmapItemIds = new Set<number>();
  for (const item of snapshot.roadmapItems) {
    try {
      const id = assertPositiveInt(item.id, 'roadmap_items.id');
      const roadmapId = assertPositiveInt(item.roadmap_id, 'roadmap_items.roadmap_id');
      if (roadmapItemIds.has(id)) {
        issues.push({ collection: 'roadmaps', recordId: id, severity: 'error', code: 'DUPLICATE_ROADMAP_ITEM_ID', message: `Duplicate roadmap_item id ${id}.` });
        continue;
      }
      if (
        item.status !== 'NOT_STARTED' &&
        item.status !== 'IN_PROGRESS' &&
        item.status !== 'COMPLETED'
      ) {
        issues.push({ collection: 'roadmaps', recordId: id, severity: 'error', code: 'INVALID_ENUM', message: `Roadmap item id ${id} has invalid status enum.` });
        continue;
      }
      const embedded: EmbeddedRoadmapItemDoc = {
        id,
        roadmapId,
        phaseNumber: Number(item.phase_number),
        phaseTitle: String(item.phase_title ?? ''),
        itemOrder: Number(item.item_order),
        title: String(item.title ?? ''),
        description: String(item.description ?? ''),
        status: item.status as RoadmapItemStatus,
        completedAt: normalizeNullableDate(item.completed_at, `roadmap_items[${id}].completed_at`),
      };
      roadmapItemIds.add(id);
      const list = itemsByRoadmapId.get(roadmapId) ?? [];
      list.push(embedded);
      itemsByRoadmapId.set(roadmapId, list);
    } catch (err) {
      issues.push({
        collection: 'roadmaps',
        recordId: item.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform roadmap item row.',
      });
    }
  }

  const roadmaps: RoadmapDoc[] = [];
  const roadmapIds = new Set<number>();
  for (const row of snapshot.roadmaps) {
    try {
      const id = assertPositiveInt(row.id, 'roadmaps.id');
      const userId = assertPositiveInt(row.user_id, 'roadmaps.user_id');
      const skillGapId = row.skill_gap_id === null || row.skill_gap_id === undefined
        ? null
        : assertPositiveInt(row.skill_gap_id, 'roadmaps.skill_gap_id');
      if (roadmapIds.has(id)) {
        issues.push({ collection: 'roadmaps', recordId: id, severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate roadmap id ${id}.` });
        continue;
      }
      if (!userIds.has(userId)) {
        issues.push({ collection: 'roadmaps', recordId: id, severity: 'error', code: 'ORPHAN_USER_REF', message: `Roadmap id ${id} references missing userId ${userId}.` });
        continue;
      }
      if (skillGapId !== null && !skillGapIds.has(skillGapId)) {
        issues.push({ collection: 'roadmaps', recordId: id, severity: 'error', code: 'ORPHAN_SKILL_GAP_REF', message: `Roadmap id ${id} references missing skillGapId ${skillGapId}.` });
        continue;
      }
      if (row.status !== 'ACTIVE' && row.status !== 'ARCHIVED') {
        issues.push({ collection: 'roadmaps', recordId: id, severity: 'error', code: 'INVALID_ENUM', message: `Roadmap id ${id} has invalid status enum.` });
        continue;
      }
      const embeddedItems = [...(itemsByRoadmapId.get(id) ?? [])].sort((a, b) =>
        a.phaseNumber !== b.phaseNumber ? a.phaseNumber - b.phaseNumber : a.itemOrder - b.itemOrder
      );
      const doc: RoadmapDoc = {
        id,
        userId,
        skillGapId,
        status: row.status,
        targetRole: String(row.target_role ?? ''),
        createdAt: normalizeDate(row.created_at, `roadmaps[${id}].created_at`),
        items: embeddedItems,
      };
      roadmapIds.add(id);
      trackBsonSize('roadmaps', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      roadmaps.push(doc);
    } catch (err) {
      issues.push({
        collection: 'roadmaps',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform roadmap row.',
      });
    }
  }

  for (const [parentRoadmapId, orphanItems] of itemsByRoadmapId.entries()) {
    if (!roadmapIds.has(parentRoadmapId)) {
      for (const orphan of orphanItems) {
        issues.push({
          collection: 'roadmaps',
          recordId: orphan.id,
          severity: 'error',
          code: 'ORPHAN_ROADMAP_ITEM',
          message: `Roadmap item id ${orphan.id} references missing roadmapId ${parentRoadmapId}.`,
        });
      }
    }
  }

  // 7. Chat Messages
  const chatMessages: ChatMessageDoc[] = [];
  const chatIds = new Set<number>();
  for (const row of snapshot.chatMessages) {
    try {
      const id = assertPositiveInt(row.id, 'chat_messages.id');
      const userId = assertPositiveInt(row.user_id, 'chat_messages.user_id');
      if (chatIds.has(id)) {
        issues.push({ collection: 'chat_messages', recordId: id, severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate chat_message id ${id}.` });
        continue;
      }
      if (!userIds.has(userId)) {
        issues.push({ collection: 'chat_messages', recordId: id, severity: 'error', code: 'ORPHAN_USER_REF', message: `Chat message id ${id} references missing userId ${userId}.` });
        continue;
      }
      if (row.role !== 'USER' && row.role !== 'ASSISTANT') {
        issues.push({ collection: 'chat_messages', recordId: id, severity: 'error', code: 'INVALID_ENUM', message: `Chat message id ${id} has invalid role enum.` });
        continue;
      }
      const doc: ChatMessageDoc = {
        id,
        userId,
        role: row.role,
        content: String(row.content ?? ''),
        createdAt: normalizeDate(row.created_at, `chat_messages[${id}].created_at`),
      };
      chatIds.add(id);
      trackBsonSize('chat_messages', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      chatMessages.push(doc);
    } catch (err) {
      issues.push({
        collection: 'chat_messages',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform chat message row.',
      });
    }
  }

  // 8. Company Suggestions
  const companySuggestions: CompanySuggestionDoc[] = [];
  const suggestionIds = new Set<number>();
  for (const row of snapshot.companySuggestions) {
    try {
      const id = assertPositiveInt(row.id, 'company_suggestions.id');
      const userId = assertPositiveInt(row.user_id, 'company_suggestions.user_id');
      const companyId = assertPositiveInt(row.company_id, 'company_suggestions.company_id');
      if (suggestionIds.has(id)) {
        issues.push({ collection: 'company_suggestions', recordId: id, severity: 'error', code: 'DUPLICATE_ID', message: `Duplicate company_suggestion id ${id}.` });
        continue;
      }
      if (!userIds.has(userId)) {
        issues.push({ collection: 'company_suggestions', recordId: id, severity: 'error', code: 'ORPHAN_USER_REF', message: `Company suggestion id ${id} references missing userId ${userId}.` });
        continue;
      }
      if (!companyIds.has(companyId)) {
        issues.push({ collection: 'company_suggestions', recordId: id, severity: 'error', code: 'ORPHAN_COMPANY_REF', message: `Company suggestion id ${id} references missing companyId ${companyId}.` });
        continue;
      }
      const doc: CompanySuggestionDoc = {
        id,
        userId,
        companyId,
        reason: String(row.reason ?? ''),
        createdAt: normalizeDate(row.created_at, `company_suggestions[${id}].created_at`),
      };
      suggestionIds.add(id);
      trackBsonSize('company_suggestions', id, doc as unknown as Record<string, unknown>, maxBsonBytesByCollection, issues);
      companySuggestions.push(doc);
    } catch (err) {
      issues.push({
        collection: 'company_suggestions',
        recordId: row.id ?? 'unknown',
        severity: 'error',
        code: 'TRANSFORM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to transform company suggestion row.',
      });
    }
  }

  return {
    companies,
    users,
    resumes,
    resumeAnalyses,
    skillGapAnalyses,
    roadmaps,
    chatMessages,
    companySuggestions,
    counters: computeCounterTargets(snapshot),
    maxBsonBytesByCollection,
    issues,
  };
}
