import type {
  ResumeContent,
  ResumeAnalysisReport,
  ResumeAnalysisHistoryItem,
  RoadmapItemStatus,
} from '../lib/schemas';
import type { RoadmapProgressResult } from '../lib/career-math';

export type { ResumeAnalysisHistoryItem };

export type WorkspaceRoute =
  | 'landing'
  | 'dashboard'
  | 'profile'
  | 'resume-builder'
  | 'resume-upload'
  | 'resume-analysis'
  | 'skill-gap'
  | 'roadmap'
  | 'career-guide'
  | 'companies'
  | 'company-directory';

export interface ProfileRecord {
  id: number;
  userId: number;
  fullName: string;
  phone: string;
  education: string;
  skills: string[];
  experience: string;
  linkedin: string;
  github: string;
  targetRole: string;
  updatedAt?: string;
}

export interface ResumeRecord {
  id: number;
  userId: number;
  title: string;
  source: 'BUILT' | 'UPLOADED' | string;
  content: ResumeContent;
  fileUrl: string | null;
  extractedText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeAnalysisRecord {
  id: number;
  resumeId: number;
  userId: number;
  atsScore: number;
  report: ResumeAnalysisReport;
  modelName: string;
  createdAt: string;
}

export interface SkillGapRecord {
  id: number;
  userId: number;
  resumeId: number | null;
  targetRole: string;
  existingSkills: string[];
  missingSkills: string[];
  recommendedSkills: string[];
  createdAt: string;
}

export interface RoadmapItemRecord {
  id: number;
  roadmapId: number;
  phaseNumber: number;
  phaseTitle: string;
  itemOrder: number;
  title: string;
  description: string;
  status: RoadmapItemStatus | string;
  completedAt: string | null;
}

export interface RoadmapRecord {
  id: number;
  userId: number;
  skillGapId: number | null;
  status: string;
  targetRole: string;
  createdAt: string;
  items: RoadmapItemRecord[];
  progress: RoadmapProgressResult;
}

export interface ChatMessageRecord {
  id: number;
  userId: number;
  role: 'USER' | 'ASSISTANT' | string;
  content: string;
  createdAt: string;
}

export interface CompanyRecord {
  id: number;
  userId?: number | null;
  name: string;
  industry: string;
  location: string;
  careerPageUrl: string;
  roles: string[];
}

export interface CompanySuggestionRecord {
  id: number;
  companyId: number;
  reason: string;
  createdAt: string;
  company: CompanyRecord;
}

export interface UserContextData {
  profile: ProfileRecord | null;
  resumes: ResumeRecord[];
  latestResume: ResumeRecord | null;
  latestAnalysis: ResumeAnalysisRecord | null;
  analysisHistory?: ResumeAnalysisHistoryItem[];
  latestSkillGap: SkillGapRecord | null;
  activeRoadmap: RoadmapRecord | null;
  companySuggestions: CompanySuggestionRecord[];
}

export interface WorkspaceContextResponse extends Omit<UserContextData, 'analysisHistory'> {
  analysisHistory?: ResumeAnalysisRecord[];
}
