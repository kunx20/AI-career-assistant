import { z } from 'zod';

// Common 7-section Resume Content Schema (used by both Builder W1 and Upload W2)
export const resumeExperienceSchema = z.object({
  company: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(160),
  duration: z.string().trim().max(80).default(''),
  bullets: z.array(z.string().trim().min(1).max(500)).default([]),
});

export const resumeProjectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  techStack: z.string().trim().max(240).default(''),
  description: z.string().trim().max(800).default(''),
  link: z.string().trim().max(260).default(''),
});

export const resumeEducationSchema = z.object({
  institution: z.string().trim().min(1).max(180),
  degree: z.string().trim().min(1).max(180),
  year: z.string().trim().max(40).default(''),
  score: z.string().trim().max(40).default(''),
});

export const RESUME_TEMPLATE_IDS = [
  'classic-executive',
  'centered-editorial',
  'modern-cobalt',
  'minimal-swiss',
  'technical-mono',
  'dark-header-pro',
  'emerald-product',
  'compact-ats',
  'warm-editorial',
  'split-header-bold',
] as const;

export const resumeTemplateIdSchema = z.enum(RESUME_TEMPLATE_IDS);
export type ResumeTemplateId = z.infer<typeof resumeTemplateIdSchema>;

export const resumeContentSchema = z.object({
  // Optional layout template choice (backward compatible with existing saved resumes)
  templateId: resumeTemplateIdSchema.optional().default('classic-executive'),
  // Section 1: Personal info
  personal: z.object({
    fullName: z.string().trim().min(1).max(120),
    email: z.string().trim().max(160).default(''),
    phone: z.string().trim().max(40).default(''),
    location: z.string().trim().max(120).default(''),
    linkedin: z.string().trim().max(260).default(''),
    github: z.string().trim().max(260).default(''),
    targetRole: z.string().trim().max(140).default(''),
  }),
  // Section 2: Summary
  summary: z.string().trim().max(1200).default(''),
  // Section 3: Skills
  skills: z.array(z.string().trim().min(1).max(80)).default([]),
  // Section 4: Experience
  experience: z.array(resumeExperienceSchema).default([]),
  // Section 5: Projects
  projects: z.array(resumeProjectSchema).default([]),
  // Section 6: Education
  education: z.array(resumeEducationSchema).default([]),
  // Section 7: Achievements & Certifications
  achievements: z.array(z.string().trim().min(1).max(320)).default([]),
});

export type ResumeContent = z.infer<typeof resumeContentSchema>;

// Profile update schema
export const profileUpdateSchema = z.object({
  fullName: z.string().trim().max(120).default(''),
  phone: z.string().trim().max(40).default(''),
  education: z.string().trim().max(400).default(''),
  skills: z.array(z.string().trim().min(1).max(80)).max(60).default([]),
  experience: z.string().trim().max(2000).default(''),
  linkedin: z.string().trim().max(260).default(''),
  github: z.string().trim().max(260).default(''),
  targetRole: z.string().trim().max(140).default(''),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const MAX_JOB_DESCRIPTION_LENGTH = 8000;

export const analyzeResumeRequestSchema = z.object({
  targetRole: z.string().trim().max(140).optional(),
  jobDescription: z
    .string()
    .max(
      MAX_JOB_DESCRIPTION_LENGTH,
      `Job description must be ${MAX_JOB_DESCRIPTION_LENGTH} characters or fewer.`
    )
    .optional()
    .transform((val) => {
      if (typeof val !== 'string') return undefined;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    }),
});

export type AnalyzeResumeRequestInput = z.infer<typeof analyzeResumeRequestSchema>;

export interface NormalizedWeakSection {
  section: string;
  issue: string;
  suggestion: string;
  priority: 'high' | 'medium' | 'low';
}

const weakSectionFieldAliases = ['weakSections', 'weak_sections', 'sectionsToImprove', 'improvements'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstNonEmptyText(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

export function normalizeWeakSections(value: unknown): NormalizedWeakSection[] {
  let entries: unknown[] | undefined;
  if (Array.isArray(value)) {
    entries = value;
  } else if (isRecord(value)) {
    const arrays = weakSectionFieldAliases
      .map((key) => value[key])
      .filter((candidate): candidate is unknown[] => Array.isArray(candidate));
    entries = arrays.find((candidate) => candidate.length > 0) ?? arrays[0];
  }

  if (!entries) return [];

  return entries.flatMap((entry): NormalizedWeakSection[] => {
    if (typeof entry === 'string') {
      const suggestion = entry.trim();
      return suggestion
        ? [{ section: 'General', issue: 'An improvement was identified.', suggestion, priority: 'medium' }]
        : [];
    }

    if (!isRecord(entry)) return [];

    const section = firstNonEmptyText(entry, ['section', 'sectionName', 'name', 'title', 'category']) || 'General';
    const issue =
      firstNonEmptyText(entry, ['issue', 'problem', 'weakness', 'description', 'observation', 'details']) ||
      'This section could be strengthened.';
    const suggestion =
      firstNonEmptyText(entry, ['suggestion', 'recommendation', 'recommendedAction', 'action', 'fix', 'improvement', 'nextStep']) ||
      'Add specific details that demonstrate your impact.';
    const rawPriority = firstNonEmptyText(entry, ['priority', 'severity', 'importance'])?.toLowerCase();
    const priority = rawPriority === 'high' || rawPriority === 'low' ? rawPriority : 'medium';

    return [{ section, issue, suggestion, priority }];
  });
}

// Resume Analysis Report schema (W3) — new JD metadata fields are optional for backward compatibility
export const resumeAnalysisReportSchema = z.object({
  hasJobDescription: z.boolean().optional(),
  jdTitleOrSummary: z.string().max(240).optional(),
  structure: z.array(z.string()).default([]),
  missingKeywords: z.array(z.string()).default([]),
  weakSections: z.array(
    z.object({
      section: z.string(),
      issue: z.string(),
      suggestion: z.string().optional(),
      priority: z.enum(['high', 'medium', 'low']).default('medium'),
    })
  ).default([]),
  suggestions: z.array(z.string()).default([]),
  rewrittenExamples: z.array(
    z.object({
      section: z.string(),
      before: z.string(),
      after: z.string(),
    })
  ).default([]),
  missingSkills: z.array(z.string()).default([]),
  deterministicBreakdown: z
    .object({
      contactScore: z.number(),
      summaryScore: z.number(),
      skillsScore: z.number(),
      experienceMetricsScore: z.number(),
      projectsEducationScore: z.number(),
      keywordScore: z.number(),
      deterministicTotal: z.number(),
      aiRubricScore: z.number(),
    })
    .optional(),
});

export type ResumeAnalysisReport = z.infer<typeof resumeAnalysisReportSchema>;

export const resumeAnalysisHistoryItemSchema = z.object({
  id: z.number().int().positive(),
  atsScore: z.number().min(0).max(100),
  createdAt: z.string(),
  hasJobDescription: z.boolean(),
  modelName: z.string(),
});

export type ResumeAnalysisHistoryItem = z.infer<typeof resumeAnalysisHistoryItemSchema>;

// Skill Gap schema (W4)
export const skillGapAiOutputSchema = z.object({
  existingSkills: z.array(z.string().trim().min(1)).default([]),
  missingSkills: z.array(z.string().trim().min(1)).default([]),
  recommendedSkills: z.array(z.string().trim().min(1)).default([]),
});

// Roadmap AI output schema (W5)
export const roadmapAiOutputSchema = z.object({
  phases: z
    .array(
      z.object({
        phaseNumber: z.number().int().min(1).max(10),
        phaseTitle: z.string().trim().min(1).max(140),
        items: z
          .array(
            z.object({
              title: z.string().trim().min(1).max(180),
              description: z.string().trim().max(400).default(''),
            })
          )
          .min(1)
          .max(8),
      })
    )
    .min(1)
    .max(6),
});

// Company Suggestion AI output schema (W7)
export const companySuggestionsAiOutputSchema = z.object({
  suggestions: z
    .array(
      z.object({
        companyId: z.number().int().positive(),
        reason: z.string().trim().min(10).max(360),
      })
    )
    .max(10),
});

export const roadmapItemStatusSchema = z.enum([
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
]);

export type RoadmapItemStatus = z.infer<typeof roadmapItemStatusSchema>;
