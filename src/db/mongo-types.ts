import { ObjectId } from 'mongodb';
import type {
  ResumeAnalysisReport,
  ResumeContent,
  RoadmapItemStatus,
} from '../lib/schemas.ts';

export const MONGO_COLLECTIONS = {
  users: 'users',
  resumes: 'resumes',
  resumeAnalyses: 'resume_analyses',
  skillGapAnalyses: 'skill_gap_analyses',
  roadmaps: 'roadmaps',
  chatMessages: 'chat_messages',
  companies: 'companies',
  companySuggestions: 'company_suggestions',
  counters: 'counters',
} as const;

export type CounterSequenceName =
  | 'users'
  | 'profiles'
  | 'resumes'
  | 'resume_analyses'
  | 'skill_gap_analyses'
  | 'roadmaps'
  | 'roadmap_items'
  | 'chat_messages'
  | 'companies'
  | 'company_suggestions';

// 1. Users collection (embeds 1:1 profile subdocument)
export interface EmbeddedProfileDoc {
  id: number;
  fullName: string;
  phone: string;
  education: string;
  skills: string[];
  experience: string;
  linkedin: string;
  github: string;
  targetRole: string;
  updatedAt: Date;
}

export interface UserDoc {
  _id?: ObjectId;
  id: number;
  /** External Firebase Auth UID preserved verbatim as string (never ObjectId). */
  uid: string;
  email: string;
  createdAt: Date;
  profile: EmbeddedProfileDoc;
}

// 2. Resumes collection
export interface ResumeDoc {
  _id?: ObjectId;
  id: number;
  userId: number;
  title: string;
  source: 'BUILT' | 'UPLOADED';
  content: ResumeContent;
  fileUrl: string | null;
  extractedText: string | null;
  createdAt: Date;
  updatedAt: Date;
}

// 3. Resume Analyses collection (unbounded history — referenced, never embedded)
export interface ResumeAnalysisDoc {
  _id?: ObjectId;
  id: number;
  resumeId: number;
  userId: number;
  atsScore: number;
  report: ResumeAnalysisReport;
  modelName: string;
  createdAt: Date;
}

// 4. Skill Gap Analyses collection
export interface SkillGapAnalysisDoc {
  _id?: ObjectId;
  id: number;
  userId: number;
  resumeId: number | null;
  targetRole: string;
  existingSkills: string[];
  missingSkills: string[];
  recommendedSkills: string[];
  createdAt: Date;
}

// 5. Roadmaps collection (embeds bounded items[] array, max 48 steps)
export interface EmbeddedRoadmapItemDoc {
  id: number;
  roadmapId: number;
  phaseNumber: number;
  phaseTitle: string;
  itemOrder: number;
  title: string;
  description: string;
  status: RoadmapItemStatus;
  completedAt: Date | null;
}

export interface RoadmapDoc {
  _id?: ObjectId;
  id: number;
  userId: number;
  skillGapId: number | null;
  status: 'ACTIVE' | 'ARCHIVED';
  targetRole: string;
  createdAt: Date;
  items: EmbeddedRoadmapItemDoc[];
}

// 6. Chat Messages collection (unbounded log — referenced, never embedded)
export interface ChatMessageDoc {
  _id?: ObjectId;
  id: number;
  userId: number;
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: Date;
}

// 7. Companies collection (global curated directory)
export interface CompanyDoc {
  _id?: ObjectId;
  id: number;
  name: string;
  industry: string;
  location: string;
  careerPageUrl: string;
  roles: string[];
}

// 8. Company Suggestions collection (user <-> company matches)
export interface CompanySuggestionDoc {
  _id?: ObjectId;
  id: number;
  userId: number;
  companyId: number;
  reason: string;
  createdAt: Date;
}

// 9. Atomic Sequence Counters collection
export interface CounterDoc {
  _id: CounterSequenceName;
  seq: number;
}

/**
 * Strict ObjectId format guard (24-char hex + BSON ObjectId.isValid)
 * to prevent runtime BSONError crashes on malformed ID inputs.
 */
export function isValidMongoObjectId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-fA-F0-9]{24}$/.test(value) &&
    ObjectId.isValid(value)
  );
}

/**
 * Serializes an embedded UserDoc.profile subdocument into the exact
 * ProfileRecord API contract shape expected by existing routes & UI.
 */
export function serializeEmbeddedProfile(user: UserDoc) {
  return {
    id: user.profile.id,
    userId: user.id,
    fullName: user.profile.fullName,
    phone: user.profile.phone,
    education: user.profile.education,
    skills: user.profile.skills,
    experience: user.profile.experience,
    linkedin: user.profile.linkedin,
    github: user.profile.github,
    targetRole: user.profile.targetRole,
    updatedAt: user.profile.updatedAt,
  };
}

/** Strips internal MongoDB `_id` while preserving the exact public API contract. */
export function stripMongoInternalId<T extends { _id?: ObjectId }>(
  doc: T
): Omit<T, '_id'> {
  const { _id: _omitted, ...rest } = doc;
  return rest;
}
