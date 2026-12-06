import type { ResumeContent, RoadmapItemStatus } from './schemas.ts';

export interface RoadmapProgressResult {
  totalItems: number;
  completedItems: number;
  inProgressItems: number;
  notStartedItems: number;
  percentage: number;
}

/**
 * Rule: Progress = completed items / total items, calculated strictly in code.
 * The AI never estimates progress %.
 */
export function calculateRoadmapProgress(
  items: ReadonlyArray<{ status: string }>
): RoadmapProgressResult {
  const totalItems = items.length;
  if (totalItems === 0) {
    return {
      totalItems: 0,
      completedItems: 0,
      inProgressItems: 0,
      notStartedItems: 0,
      percentage: 0,
    };
  }

  let completedItems = 0;
  let inProgressItems = 0;
  let notStartedItems = 0;

  for (const item of items) {
    if (item.status === 'COMPLETED') completedItems += 1;
    else if (item.status === 'IN_PROGRESS') inProgressItems += 1;
    else notStartedItems += 1;
  }

  const percentage = Math.round((completedItems / totalItems) * 100);
  return {
    totalItems,
    completedItems,
    inProgressItems,
    notStartedItems,
    percentage,
  };
}

export interface DeterministicAtsBreakdown {
  contactScore: number; // max 15
  summaryScore: number; // max 10
  skillsScore: number; // max 20
  experienceMetricsScore: number; // max 25
  projectsEducationScore: number; // max 15
  keywordScore: number; // max 15
  deterministicTotal: number; // max 100
}

const ROLE_KEYWORDS: Record<string, string[]> = {
  'full-stack': ['typescript', 'react', 'node', 'sql', 'api', 'git', 'testing', 'docker', 'postgresql'],
  frontend: ['react', 'typescript', 'javascript', 'css', 'accessibility', 'html', 'next', 'performance'],
  backend: ['api', 'sql', 'postgresql', 'node', 'python', 'authentication', 'caching', 'docker', 'system design'],
  data: ['python', 'sql', 'pandas', 'analytics', 'tableau', 'statistics', 'etl', 'machine learning'],
  product: ['roadmap', 'metrics', 'kpi', 'stakeholder', 'user research', 'a/b', 'agile', 'prioritization'],
  devops: ['docker', 'kubernetes', 'ci/cd', 'terraform', 'aws', 'gcp', 'linux', 'monitoring'],
};

const METRIC_REGEX = /\b(\d+%|\$\d+|\d+x|\d+\+|\d+\s?(ms|sec|seconds|hours|days|users|customers|projects|engineers|k|m))\b/i;

const KNOWN_JD_PHRASES: ReadonlyArray<string> = [
  'typescript',
  'javascript',
  'react',
  'next.js',
  'nextjs',
  'node.js',
  'nodejs',
  'express',
  'python',
  'java',
  'golang',
  'rust',
  'c++',
  'sql',
  'postgresql',
  'postgres',
  'mysql',
  'mongodb',
  'redis',
  'graphql',
  'rest api',
  'rest apis',
  'microservices',
  'system design',
  'docker',
  'kubernetes',
  'terraform',
  'ci/cd',
  'github actions',
  'aws',
  'gcp',
  'azure',
  'linux',
  'git',
  'tailwind',
  'html',
  'css',
  'accessibility',
  'playwright',
  'jest',
  'vitest',
  'testing',
  'observability',
  'prometheus',
  'kafka',
  'machine learning',
  'deep learning',
  'pytorch',
  'tensorflow',
  'rag',
  'llm',
  'pandas',
  'numpy',
  'dbt',
  'tableau',
  'power bi',
  'etl',
  'analytics',
  'statistics',
  'a/b testing',
  'product roadmap',
  'stakeholder',
  'user research',
  'agile',
  'scrum',
  'figma',
  'design systems',
  'authentication',
  'oauth',
  'security',
  'caching',
  'performance',
];

const JD_STOPWORDS = new Set([
  'about', 'above', 'across', 'after', 'again', 'against', 'all', 'also', 'always', 'among',
  'and', 'any', 'are', 'around', 'as', 'at', 'be', 'because', 'been', 'before', 'being',
  'below', 'between', 'both', 'build', 'building', 'built', 'but', 'by', 'can', 'candidate',
  'candidates', 'collaborate', 'collaborating', 'collaboration', 'company', 'complex', 'core',
  'create', 'cross', 'culture', 'current', 'customer', 'customers', 'daily', 'day', 'deep',
  'deliver', 'delivering', 'delivery', 'demonstrated', 'description', 'develop', 'developer',
  'developing', 'development', 'diverse', 'drive', 'driving', 'during', 'each', 'early',
  'effective', 'end', 'engineer', 'engineering', 'engineers', 'ensure', 'ensuring', 'environment',
  'equal', 'etc', 'every', 'excellent', 'exciting', 'existing', 'experience', 'experienced',
  'expertise', 'fast', 'features', 'field', 'first', 'focus', 'focused', 'for', 'from', 'full',
  'functional', 'future', 'global', 'good', 'great', 'grow', 'growing', 'growth', 'hands',
  'have', 'having', 'help', 'helping', 'her', 'here', 'high', 'highly', 'hiring', 'his',
  'how', 'hybrid', 'ideal', 'impact', 'implement', 'improve', 'improving', 'in', 'include',
  'including', 'industry', 'innovative', 'into', 'is', 'it', 'its', 'job', 'join', 'just',
  'key', 'knowledge', 'large', 'lead', 'leading', 'learn', 'learning', 'level', 'like',
  'looking', 'love', 'maintain', 'make', 'making', 'manage', 'management', 'many', 'may',
  'member', 'members', 'mentoring', 'mission', 'modern', 'more', 'most', 'must', 'need',
  'needed', 'new', 'next', 'not', 'now', 'of', 'offer', 'office', 'on', 'one', 'only', 'open',
  'opportunity', 'or', 'order', 'organization', 'other', 'our', 'out', 'over', 'own', 'owner',
  'ownership', 'paced', 'part', 'partner', 'passionate', 'people', 'per', 'person', 'place',
  'plan', 'planning', 'platform', 'plus', 'position', 'preferred', 'problem', 'problems',
  'process', 'product', 'production', 'products', 'proficiency', 'proficient', 'program',
  'project', 'projects', 'proven', 'provide', 'providing', 'qualifications', 'quality',
  'real', 'related', 'relevant', 'reliable', 'remote', 'required', 'requirements', 'responsibilities',
  'responsibility', 'results', 'role', 'roles', 'salary', 'same', 'scalable', 'scale',
  'seeking', 'senior', 'service', 'services', 'set', 'share', 'shipping', 'should', 'similar',
  'size', 'skill', 'skills', 'software', 'solid', 'solution', 'solutions', 'some', 'solving',
  'stack', 'standards', 'start', 'startup', 'status', 'strong', 'success', 'successful',
  'such', 'support', 'supporting', 'system', 'systems', 'take', 'team', 'teams', 'tech',
  'technical', 'technologies', 'technology', 'than', 'that', 'the', 'their', 'them', 'then',
  'there', 'these', 'they', 'this', 'those', 'through', 'time', 'to', 'together', 'tools',
  'top', 'track', 'under', 'understanding', 'up', 'use', 'used', 'user', 'users', 'using',
  'values', 'various', 'very', 'want', 'way', 'we', 'web', 'well', 'what', 'when', 'where',
  'which', 'while', 'who', 'why', 'will', 'with', 'within', 'without', 'work', 'working',
  'world', 'would', 'write', 'writing', 'written', 'year', 'years', 'you', 'your',
]);

/**
 * Deterministically extracts normalized high-signal keywords and skills from a pasted Job Description.
 */
export function extractJdKeywords(jobDescription: string): string[] {
  const normalized = jobDescription.trim().toLowerCase();
  if (!normalized) return [];

  const extracted: string[] = [];
  const seen = new Set<string>();

  const addKeyword = (kw: string) => {
    const clean = kw.trim().toLowerCase();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    extracted.push(clean);
  };

  // 1. Match known multi-word and single-word technical/domain skill phrases first
  for (const phrase of KNOWN_JD_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9+#.])${escaped}([^a-z0-9+#.]|$)`, 'i');
    if (regex.test(normalized)) {
      addKeyword(phrase);
    }
  }

  // 2. Extract frequent domain tokens (3+ chars, excluding generic hiring stopwords)
  const rawTokens = normalized.match(/[a-z][a-z0-9+#./-]{2,28}/g) ?? [];
  const freq = new Map<string, number>();
  for (const raw of rawTokens) {
    const token = raw.replace(/^[./-]+|[./-]+$/g, '');
    if (token.length < 3 || JD_STOPWORDS.has(token) || seen.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }

  const rankedTokens = Array.from(freq.entries())
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .map(([token]) => token);

  for (const token of rankedTokens) {
    if (extracted.length >= 20) break;
    addKeyword(token);
  }

  return extracted.slice(0, 20);
}

/**
 * Produces a concise display summary (first non-empty line, capped to 120 chars) for a pasted JD.
 */
export function summarizeJdTitle(jobDescription: string): string {
  const firstLine = jobDescription
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  if (!firstLine) return 'Custom Job Description';
  return firstLine.length > 120 ? `${firstLine.slice(0, 117).trimEnd()}...` : firstLine;
}

/**
 * Computes a deterministic, repeatable ATS score (0-100) from structured resume data.
 * When a non-empty Job Description is supplied, keyword overlap is calculated against
 * deterministically extracted JD keywords; otherwise preserves standard role-based scoring.
 */
export function computeDeterministicAtsScore(
  content: ResumeContent,
  targetRole = '',
  jobDescription?: string
): DeterministicAtsBreakdown {
  // 1. Contact & Links (max 15)
  let contactScore = 0;
  if (content.personal.fullName.trim().length >= 3) contactScore += 5;
  if (content.personal.email.includes('@')) contactScore += 4;
  if (content.personal.phone.trim().length >= 7) contactScore += 3;
  if (content.personal.linkedin.trim() || content.personal.github.trim()) contactScore += 3;

  // 2. Summary (max 10)
  const summaryWords = content.summary.trim().split(/\s+/).filter(Boolean).length;
  let summaryScore = 0;
  if (summaryWords >= 20 && summaryWords <= 90) summaryScore = 10;
  else if (summaryWords >= 10) summaryScore = 6;
  else if (summaryWords > 0) summaryScore = 3;

  // 3. Skills breadth (max 20)
  const uniqueSkills = new Set(content.skills.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const skillsScore = Math.min(20, uniqueSkills.size * 2.5);

  // 4. Experience & Quantified Impact (max 25)
  let experienceMetricsScore = 0;
  const allBullets = content.experience.flatMap((e) => e.bullets);
  if (content.experience.length >= 1) experienceMetricsScore += 8;
  if (allBullets.length >= 3) experienceMetricsScore += 7;
  const metricHits =
    allBullets.filter((b) => METRIC_REGEX.test(b)).length +
    content.projects.filter((p) => METRIC_REGEX.test(p.description)).length +
    content.achievements.filter((a) => METRIC_REGEX.test(a)).length;
  experienceMetricsScore += Math.min(10, metricHits * 4);

  // 5. Projects, Education & Achievements (max 15)
  let projectsEducationScore = 0;
  if (content.projects.length >= 1) projectsEducationScore += 6;
  if (content.projects.length >= 2) projectsEducationScore += 2;
  if (content.education.length >= 1) projectsEducationScore += 5;
  if (content.achievements.length >= 1) projectsEducationScore += 2;

  // 6. Role or Job Description Keyword Alignment (max 15)
  const corpus = [
    content.summary,
    ...content.skills,
    ...content.experience.flatMap((e) => [e.role, ...e.bullets]),
    ...content.projects.flatMap((p) => [p.name, p.techStack, p.description]),
    ...content.achievements,
  ]
    .join(' ')
    .toLowerCase();

  const cleanedJd = typeof jobDescription === 'string' ? jobDescription.trim() : '';
  const jdKeywords = cleanedJd ? extractJdKeywords(cleanedJd) : [];

  let keywords: string[];
  if (jdKeywords.length > 0) {
    keywords = jdKeywords;
  } else {
    const roleLower = (targetRole || content.personal.targetRole || '').toLowerCase();
    const matchedBucket = Object.entries(ROLE_KEYWORDS).find(([key]) =>
      roleLower.includes(key)
    );
    keywords = matchedBucket ? matchedBucket[1] : ROLE_KEYWORDS['full-stack'];
  }

  const keywordMatches = keywords.filter((kw) => corpus.includes(kw)).length;
  const keywordScore = Math.min(15, Math.round((keywordMatches / keywords.length) * 15));

  const deterministicTotal = Math.min(
    100,
    Math.round(
      contactScore +
        summaryScore +
        skillsScore +
        experienceMetricsScore +
        projectsEducationScore +
        keywordScore
    )
  );

  return {
    contactScore: Math.round(contactScore),
    summaryScore: Math.round(summaryScore),
    skillsScore: Math.round(skillsScore),
    experienceMetricsScore: Math.round(experienceMetricsScore),
    projectsEducationScore: Math.round(projectsEducationScore),
    keywordScore: Math.round(keywordScore),
    deterministicTotal,
  };
}

/**
 * Combines deterministic ATS score (65%) with AI rubric score (35%) in code.
 */
export function combineAtsScore(deterministicScore: number, aiRubricScore: number): number {
  const clampedDet = Math.max(0, Math.min(100, deterministicScore));
  const clampedAi = Math.max(0, Math.min(100, aiRubricScore));
  return Math.round(clampedDet * 0.65 + clampedAi * 0.35);
}

/**
 * Rule 5: Never hallucinate company data.
 * Filters AI company suggestions so only real Company table IDs pass through, deduplicated.
 */
export function validateCompanySuggestions<T extends { companyId: number; reason: string }>(
  suggestions: ReadonlyArray<T>,
  validCompanyIds: ReadonlySet<number>
): T[] {
  const seen = new Set<number>();
  const verified: T[] = [];
  for (const item of suggestions) {
    if (!validCompanyIds.has(item.companyId)) continue;
    if (seen.has(item.companyId)) continue;
    seen.add(item.companyId);
    verified.push(item);
  }
  return verified;
}

/**
 * Detects real file type from binary magic bytes rather than trusting file extension.
 */
export function detectUploadFileType(buffer: Uint8Array): 'pdf' | 'docx' | null {
  if (buffer.length < 4) return null;
  // %PDF
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return 'pdf';
  }
  // PK (ZIP container used by DOCX)
  if (buffer[0] === 0x50 && buffer[1] === 0x4b) {
    return 'docx';
  }
  return null;
}

export function isUploadMimeTypeValid(
  fileType: 'pdf' | 'docx',
  mimeType: string
): boolean {
  const expectedMimeType =
    fileType === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return mimeType.toLowerCase() === expectedMimeType;
}

/**
 * Preserves COMPLETED statuses when regenerating a roadmap by matching normalized titles.
 */
export function carryOverCompletedStatus(
  newTitle: string,
  previousCompletedTitles: ReadonlySet<string>
): RoadmapItemStatus {
  const normalized = newTitle.trim().toLowerCase();
  return previousCompletedTitles.has(normalized) ? 'COMPLETED' : 'NOT_STARTED';
}

/**
 * Ensures external URLs only use safe http/https schemes to prevent javascript: XSS.
 */
export function toSafeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Wraps untrusted resume or user-supplied text in explicit data delimiters for prompt-injection defense.
 */
export function wrapUntrustedData(label: string, text: string): string {
  const cleaned = text.replace(/<\/?UNTRUSTED_[^>]+>/gi, '[stripped-tag]');
  return `<UNTRUSTED_${label.toUpperCase()}_DATA>\n${cleaned}\n</UNTRUSTED_${label.toUpperCase()}_DATA>`;
}

/**
 * Sanitizes an optional Job Description by trimming, enforcing the 8,000-char cap,
 * stripping tag-breakout sequences, and wrapping inside <UNTRUSTED_JD_DATA> delimiters.
 */
export function sanitizeJobDescription(rawJobDescription: string): string {
  const capped = rawJobDescription.trim().slice(0, 8000);
  return wrapUntrustedData('JD', capped);
}

/**
 * Computes a deterministic overall Career Readiness score (0-100) combining
 * Latest ATS Score (60%) and Roadmap Progress % (40%).
 * Gracefully re-weights or excludes missing metrics without returning NaN.
 */
export function computeCareerReadiness(params: {
  atsScore?: number | null;
  roadmapPercentage?: number | null;
}): number {
  const scores: number[] = [];
  const weights: number[] = [];

  if (typeof params.atsScore === 'number' && !Number.isNaN(params.atsScore)) {
    scores.push(Math.max(0, Math.min(100, params.atsScore)));
    weights.push(0.6);
  }
  if (typeof params.roadmapPercentage === 'number' && !Number.isNaN(params.roadmapPercentage)) {
    scores.push(Math.max(0, Math.min(100, params.roadmapPercentage)));
    weights.push(0.4);
  }

  if (scores.length === 0) return 0;

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight === 0) return 0;

  const weightedSum = scores.reduce((acc, score, idx) => acc + score * weights[idx], 0);
  return Math.round(weightedSum / totalWeight);
}

/**
 * Formats an English possessive cleanly without double s's
 * (e.g. "Apollo Hospitals" -> "Apollo Hospitals'", "Razorpay" -> "Razorpay's").
 */
export function formatPossessive(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '';
  return /s$/i.test(trimmed) ? `${trimmed}'` : `${trimmed}'s`;
}

export interface CompanyMatchInput {
  name?: string;
  industry?: string;
  location?: string;
  roles: string[];
}

export interface CompanyMatchEvaluation {
  score: number;
  matchedSkills: string[];
  matchedRoles: string[];
  roleAlignmentScore: number;
  skillOverlapScore: number;
}

const ROLE_FAMILY_SKILLS: Array<{
  family: string;
  rolePatterns: RegExp[];
  skills: string[];
}> = [
  {
    family: 'fullstack',
    rolePatterns: [/full[\s-]?stack/i, /web developer/i, /web engineer/i],
    skills: [
      'typescript',
      'javascript',
      'react',
      'next.js',
      'node.js',
      'express',
      'postgresql',
      'sql',
      'rest apis',
      'tailwind css',
      'graphql',
      'mongodb',
      'git',
      'docker',
      'html',
      'css',
    ],
  },
  {
    family: 'frontend',
    rolePatterns: [/front[\s-]?end/i, /ui engineer/i, /developer experience/i],
    skills: [
      'typescript',
      'javascript',
      'react',
      'next.js',
      'tailwind css',
      'css',
      'html',
      'git',
      'testing',
      'playwright',
      'figma',
      'rest apis',
    ],
  },
  {
    family: 'backend',
    rolePatterns: [/back[\s-]?end/i, /api engineer/i, /platform engineer/i],
    skills: [
      'node.js',
      'typescript',
      'python',
      'java',
      'go',
      'postgresql',
      'sql',
      'rest apis',
      'redis',
      'docker',
      'kubernetes',
      'microservices',
      'git',
      'system design',
    ],
  },
  {
    family: 'software',
    rolePatterns: [/software engineer/i, /\bsde\b/i, /application developer/i],
    skills: [
      'typescript',
      'javascript',
      'react',
      'node.js',
      'python',
      'java',
      'postgresql',
      'sql',
      'rest apis',
      'git',
      'docker',
      'testing',
      'system design',
    ],
  },
  {
    family: 'devops',
    rolePatterns: [/devops/i, /site reliability/i, /\bsre\b/i, /cloud/i, /systems engineer/i, /solutions architect/i],
    skills: [
      'docker',
      'kubernetes',
      'aws',
      'gcp',
      'azure',
      'ci/cd',
      'terraform',
      'linux',
      'go',
      'python',
      'networking',
      'git',
      'redis',
    ],
  },
  {
    family: 'security',
    rolePatterns: [/security/i, /cybersecurity/i, /infosec/i],
    skills: [
      'security',
      'networking',
      'linux',
      'python',
      'go',
      'iam',
      'owasp',
      'cloud security',
      'siem',
    ],
  },
  {
    family: 'data-eng',
    rolePatterns: [/data engineer/i, /machine learning/i, /\bml\b/i, /\bai\b/i, /data scientist/i],
    skills: [
      'python',
      'sql',
      'postgresql',
      'spark',
      'airflow',
      'pandas',
      'pytorch',
      'tensorflow',
      'machine learning',
      'statistics',
      'etl',
    ],
  },
  {
    family: 'analytics',
    rolePatterns: [/data analyst/i, /business analyst/i, /product analyst/i, /financial analyst/i, /finance analyst/i, /supply chain/i],
    skills: [
      'sql',
      'excel',
      'tableau',
      'power bi',
      'python',
      'analytics',
      'statistics',
      'financial modeling',
    ],
  },
  {
    family: 'design',
    rolePatterns: [/designer/i, /ui\/ux/i, /\bux\b/i],
    skills: [
      'figma',
      'ui/ux',
      'design systems',
      'prototyping',
      'user research',
      'css',
      'tailwind css',
      'html',
    ],
  },
  {
    family: 'qa',
    rolePatterns: [/\bqa\b/i, /quality/i, /automation engineer/i, /test engineer/i],
    skills: [
      'playwright',
      'cypress',
      'selenium',
      'testing',
      'typescript',
      'javascript',
      'ci/cd',
      'git',
      'rest apis',
    ],
  },
  {
    family: 'mobile',
    rolePatterns: [/mobile/i, /android/i, /\bios\b/i, /flutter/i],
    skills: ['kotlin', 'swift', 'android', 'ios', 'react native', 'flutter', 'typescript', 'rest apis'],
  },
  {
    family: 'product',
    rolePatterns: [/product manager/i, /program manager/i, /developer advocate/i],
    skills: ['product strategy', 'roadmapping', 'agile', 'analytics', 'user research', 'sql'],
  },
  {
    family: 'healthcare-ops',
    rolePatterns: [/healthcare/i, /clinical/i, /operations/i, /marketing/i, /brand/i, /\bhr\b/i, /customer success/i, /consultant/i, /technical writer/i, /support engineer/i],
    skills: [
      'clinical systems',
      'healthcare operations',
      'ehr',
      'hipaa',
      'operations',
      'crm',
      'seo',
      'digital marketing',
      'consulting',
      'excel',
    ],
  },
];

const RELATED_FAMILIES: Record<string, string[]> = {
  fullstack: ['software', 'frontend', 'backend'],
  frontend: ['fullstack', 'software', 'design'],
  backend: ['fullstack', 'software', 'devops'],
  software: ['fullstack', 'frontend', 'backend'],
  devops: ['backend', 'software', 'security'],
  security: ['devops', 'backend'],
  'data-eng': ['analytics', 'backend'],
  analytics: ['data-eng', 'product'],
  design: ['frontend', 'product'],
  qa: ['frontend', 'fullstack', 'software'],
  mobile: ['frontend', 'software'],
  product: ['analytics', 'design'],
  'healthcare-ops': ['analytics'],
};

function detectFamilies(text: string): string[] {
  const matched: string[] = [];
  for (const entry of ROLE_FAMILY_SKILLS) {
    if (entry.rolePatterns.some((pattern) => pattern.test(text))) {
      matched.push(entry.family);
    }
  }
  return matched;
}

function normalizeSkillToken(raw: string): string {
  return raw.toLowerCase().trim().replace(/\s+/g, ' ');
}

function skillsMatch(candidateSkill: string, expectedSkill: string): boolean {
  const a = normalizeSkillToken(candidateSkill);
  const b = normalizeSkillToken(expectedSkill);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) && b.length >= 3) return true;
  if (b.includes(a) && a.length >= 3) return true;
  // Common aliases
  if ((a === 'postgres' && b === 'postgresql') || (a === 'postgresql' && b === 'postgres')) return true;
  if ((a === 'node' && b === 'node.js') || (a === 'node.js' && b === 'node')) return true;
  if ((a === 'next' && b === 'next.js') || (a === 'next.js' && b === 'next')) return true;
  if ((a === 'rest' && b === 'rest apis') || (a === 'rest apis' && b === 'rest')) return true;
  if ((a === 'tailwind' && b === 'tailwind css') || (a === 'tailwind css' && b === 'tailwind')) return true;
  return false;
}

function tokenizeRoleWords(text: string): string[] {
  const stop = new Set(['and', 'the', 'for', 'with', 'senior', 'junior', 'lead', 'staff', 'intern', 'associate', 'specialist']);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+.#/\s-]/g, ' ')
    .split(/[\s/-]+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textContainsWholeSkill(haystack: string, skill: string): boolean {
  const norm = normalizeSkillToken(skill);
  if (!norm) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(norm)}(?:$|[^a-z0-9])`, 'i');
  return pattern.test(haystack);
}

const INDUSTRY_PRIORITY_SKILLS: Array<{ pattern: RegExp; prioritySkills: string[]; bonus: number; domain: string }> = [
  {
    pattern: /cloud\s*&\s*web|web infrastructure/i,
    prioritySkills: ['next.js', 'react', 'typescript', 'tailwind css', 'node.js', 'git'],
    bonus: 6,
    domain: 'engineering',
  },
  {
    pattern: /developer tools\s*&\s*saas/i,
    prioritySkills: ['typescript', 'react', 'node.js', 'git', 'rest apis', 'postgresql'],
    bonus: 5,
    domain: 'engineering',
  },
  {
    pattern: /developer tools/i,
    prioritySkills: ['rest apis', 'typescript', 'node.js', 'react', 'git', 'testing'],
    bonus: 4,
    domain: 'engineering',
  },
  {
    pattern: /fintech\s*&\s*payments/i,
    prioritySkills: ['node.js', 'postgresql', 'rest apis', 'sql', 'typescript', 'redis'],
    bonus: 4,
    domain: 'engineering',
  },
  {
    pattern: /fintech/i,
    prioritySkills: ['postgresql', 'node.js', 'typescript', 'react', 'rest apis', 'sql'],
    bonus: 5,
    domain: 'engineering',
  },
  {
    pattern: /design\s*&\s*collaboration/i,
    prioritySkills: ['react', 'typescript', 'tailwind css', 'css', 'figma', 'node.js'],
    bonus: 4,
    domain: 'engineering',
  },
  {
    pattern: /saas|productivity/i,
    prioritySkills: ['typescript', 'react', 'node.js', 'postgresql', 'rest apis', 'sql'],
    bonus: 3,
    domain: 'engineering',
  },
  {
    pattern: /enterprise|consumer tech|e-commerce|cloud\s*&\s*security/i,
    prioritySkills: ['typescript', 'node.js', 'react', 'sql', 'postgresql', 'rest apis', 'docker'],
    bonus: 2,
    domain: 'engineering',
  },
  {
    pattern: /healthcare|healthtech/i,
    prioritySkills: ['clinical systems', 'healthcare operations', 'ehr', 'hipaa', 'sql'],
    bonus: 4,
    domain: 'healthcare',
  },
  {
    pattern: /consulting|advisory/i,
    prioritySkills: ['excel', 'power bi', 'tableau', 'sql', 'consulting', 'financial modeling'],
    bonus: 4,
    domain: 'consulting',
  },
];

/**
 * Evaluates how well a candidate's skills and target role align with a company's
 * active roles and industry. Returns a differentiated percentage score, matched skills,
 * and matched role titles.
 */
export function evaluateCompanyMatch(
  candidateSkills: string[],
  company: CompanyMatchInput,
  targetRole: string
): CompanyMatchEvaluation {
  const cleanCandidateSkills = (candidateSkills || [])
    .map((s) => s.trim())
    .filter(Boolean);
  const companyRoles = (company.roles || []).map((r) => r.trim()).filter(Boolean);
  const industry = (company.industry || '').trim();
  const cleanTargetRole = (targetRole || '').trim();

  if (cleanCandidateSkills.length === 0) {
    return {
      score: 45,
      matchedSkills: [],
      matchedRoles: [],
      roleAlignmentScore: 0,
      skillOverlapScore: 0,
    };
  }

  const targetFamilies = detectFamilies(cleanTargetRole);
  const targetWords = new Set(tokenizeRoleWords(cleanTargetRole));
  const coveredTargetWords = new Set<string>();

  // 1. Role alignment & matched role titles
  let exactRoleHits = 0;
  let adjacentRoleHits = 0;
  let literalSkillHits = 0;
  const matchedRoles: string[] = [];
  const relevantExpectedSkills = new Set<string>();
  const allCompanyExpectedSkills = new Set<string>();

  for (const role of companyRoles) {
    const roleLower = role.toLowerCase();
    const roleFamilies = detectFamilies(roleLower);
    const roleWords = tokenizeRoleWords(roleLower);

    const roleSkillPool: string[] = [];
    for (const fam of roleFamilies) {
      const def = ROLE_FAMILY_SKILLS.find((f) => f.family === fam);
      if (def) {
        def.skills.forEach((sk) => {
          roleSkillPool.push(sk);
          allCompanyExpectedSkills.add(sk);
        });
      }
    }

    // Whole-word literal skill match (backward compatibility when skill names appear in companyRoles)
    for (const cand of cleanCandidateSkills) {
      if (textContainsWholeSkill(roleLower, cand)) {
        literalSkillHits += 1;
        relevantExpectedSkills.add(normalizeSkillToken(cand));
        allCompanyExpectedSkills.add(normalizeSkillToken(cand));
      }
    }

    const directFamilyHit =
      targetFamilies.length > 0 && roleFamilies.some((f) => targetFamilies.includes(f));
    const relatedFamilyHit =
      targetFamilies.length > 0 &&
      roleFamilies.some((f) =>
        targetFamilies.some((tf) => (RELATED_FAMILIES[tf] || []).includes(f))
      );

    const sharedWords = roleWords.filter((w) => targetWords.has(w));
    const directWordRatio = targetWords.size > 0 ? sharedWords.length / targetWords.size : 0;

    if (directFamilyHit || directWordRatio >= 0.65) {
      exactRoleHits += 1;
      matchedRoles.push(role);
      sharedWords.forEach((w) => coveredTargetWords.add(w));
      roleSkillPool.forEach((sk) => relevantExpectedSkills.add(sk));
    } else if (relatedFamilyHit || directWordRatio >= 0.4) {
      adjacentRoleHits += 1;
      matchedRoles.push(role);
      sharedWords.forEach((w) => coveredTargetWords.add(w));
      roleSkillPool.forEach((sk) => relevantExpectedSkills.add(sk));
    }
  }

  // Industry affinity & skill priority ordering
  let industryBonus = 0;
  let prioritySkills: string[] = [];
  const targetIsEngineering = targetFamilies.some((f) =>
    ['fullstack', 'frontend', 'backend', 'software', 'devops', 'qa', 'mobile'].includes(f)
  );

  for (const entry of INDUSTRY_PRIORITY_SKILLS) {
    if (entry.pattern.test(industry)) {
      prioritySkills = entry.prioritySkills;
      if (entry.domain === 'engineering' && targetIsEngineering && (exactRoleHits > 0 || adjacentRoleHits > 0)) {
        industryBonus = entry.bonus;
      } else if (entry.domain !== 'engineering' && !targetIsEngineering && (exactRoleHits > 0 || adjacentRoleHits > 0)) {
        industryBonus = entry.bonus;
      }
      break;
    }
  }

  // 2. Skill overlap (against relevant matched-role skills when roles match, else all company skills)
  const skillPoolToCompare =
    relevantExpectedSkills.size > 0 ? relevantExpectedSkills : allCompanyExpectedSkills;

  const matchedSkillsRaw: string[] = [];
  const seenNormalized = new Set<string>();

  for (const cand of cleanCandidateSkills) {
    const norm = normalizeSkillToken(cand);
    if (seenNormalized.has(norm)) continue;

    let hit = false;
    for (const expected of skillPoolToCompare) {
      if (skillsMatch(cand, expected)) {
        hit = true;
        break;
      }
    }

    if (hit) {
      seenNormalized.add(norm);
      matchedSkillsRaw.push(cand);
    }
  }

  // Sort matchedSkills so industry-relevant skills appear first on each company card
  const matchedSkills = [...matchedSkillsRaw].sort((a, b) => {
    const aIdx = prioritySkills.findIndex((p) => skillsMatch(a, p));
    const bIdx = prioritySkills.findIndex((p) => skillsMatch(b, p));
    const aRank = aIdx === -1 ? 999 : aIdx;
    const bRank = bIdx === -1 ? 999 : bIdx;
    return aRank - bRank;
  });

  // 3. Calculate fine-grained, differentiated score components
  const totalRoles = Math.max(1, companyRoles.length);
  const roleDensity = (exactRoleHits * 1.0 + adjacentRoleHits * 0.55) / totalRoles;
  const wordCoverageRatio =
    targetWords.size > 0 ? Math.min(1, coveredTargetWords.size / targetWords.size) : 0;

  let roleAlignmentScore = 0;
  if (exactRoleHits > 0) {
    roleAlignmentScore = Math.min(
      38,
      18 +
        Math.min(2, exactRoleHits - 1) * 4 +
        Math.min(3, adjacentRoleHits) * 3 +
        Math.round(roleDensity * 8) +
        Math.round(wordCoverageRatio * 4)
    );
  } else if (adjacentRoleHits > 0) {
    roleAlignmentScore = Math.min(
      26,
      10 + Math.min(3, adjacentRoleHits) * 4 + Math.round(roleDensity * 6)
    );
  } else if (literalSkillHits > 0) {
    roleAlignmentScore = Math.min(24, 14 + literalSkillHits * 3);
  }

  // Skill precision: reward matching industry priority skills in addition to overall overlap
  const priorityMatches = prioritySkills.filter((p) =>
    matchedSkills.some((cand) => skillsMatch(cand, p))
  ).length;
  const priorityRatio =
    prioritySkills.length > 0 ? Math.min(1, priorityMatches / Math.min(prioritySkills.length, 5)) : 0;

  const effectiveDenominator = Math.max(4, Math.min(cleanCandidateSkills.length, 9));
  const skillRatio = Math.min(1, matchedSkills.length / effectiveDenominator);
  const domainMultiplier =
    exactRoleHits > 0 ? 1 : adjacentRoleHits > 0 ? 0.85 : literalSkillHits > 0 ? 0.85 : 0.35;

  const skillOverlapScore = Math.round((skillRatio * 24 + priorityRatio * 8) * domainMultiplier);

  const baseFloor = exactRoleHits > 0 ? 20 : adjacentRoleHits > 0 ? 19 : 22;
  const rawScore = baseFloor + roleAlignmentScore + skillOverlapScore + industryBonus;

  const ceiling =
    exactRoleHits > 0 ? 96 : adjacentRoleHits > 0 ? 82 : literalSkillHits > 0 ? 86 : 44;
  const score = Math.min(ceiling, Math.max(26, Math.round(rawScore)));

  return {
    score,
    matchedSkills,
    matchedRoles,
    roleAlignmentScore,
    skillOverlapScore,
  };
}

/**
 * Computes deterministic role match percentage based on role & skill overlap
 * with company roles, target role, and optional industry context.
 */
export function computeCompanyRoleMatch(
  candidateSkills: string[],
  companyRoles: string[],
  targetRole: string,
  industry?: string
): number {
  return evaluateCompanyMatch(
    candidateSkills,
    { roles: companyRoles, industry },
    targetRole
  ).score;
}

/**
 * Builds a concise, natural Indian English match explanation using verified
 * matched skills, matched roles, and proper possessive grammar.
 */
export function buildCompanyMatchReason(params: {
  companyName: string;
  industry: string;
  location: string;
  targetRole: string;
  evaluation: CompanyMatchEvaluation;
}): string {
  const { companyName, industry, location, targetRole, evaluation } = params;
  const possessive = formatPossessive(companyName);
  const topSkills = evaluation.matchedSkills.slice(0, 3);
  const topRoles = evaluation.matchedRoles.slice(0, 2);

  const skillText =
    topSkills.length > 1
      ? `${topSkills.slice(0, -1).join(', ')} and ${topSkills[topSkills.length - 1]}`
      : topSkills[0] || '';

  const roleText =
    topRoles.length > 1
      ? `${topRoles[0]} and ${topRoles[1]}`
      : topRoles[0] || targetRole || 'engineering';

  if (skillText && topRoles.length > 0) {
    return `Strong alignment for ${targetRole || 'your target role'} — your ${skillText} skills match ${possessive} ${roleText} openings in ${location}.`;
  }
  if (topRoles.length > 0) {
    return `Active hiring fit for ${possessive} ${roleText} roles across its ${industry} team in ${location}.`;
  }
  return `Verified ${industry} organisation in ${location} with transferable roles worth exploring alongside ${possessive} active openings.`;
}

export interface RankedCompanyMatch<T extends CompanyMatchInput> {
  company: T;
  evaluation: CompanyMatchEvaluation;
  reason: string;
}

/**
 * Ranks a list of directory companies from highest to lowest fit for a candidate's
 * skills and target role, ensuring relevant companies appear first.
 */
export function rankCompaniesForCandidate<T extends CompanyMatchInput & { name: string; industry: string; location: string }>(
  companies: T[],
  candidateSkills: string[],
  targetRole: string
): RankedCompanyMatch<T>[] {
  return companies
    .map((company) => {
      const evaluation = evaluateCompanyMatch(candidateSkills, company, targetRole);
      const reason = buildCompanyMatchReason({
        companyName: company.name,
        industry: company.industry,
        location: company.location,
        targetRole,
        evaluation,
      });
      return { company, evaluation, reason };
    })
    .sort((a, b) => {
      if (b.evaluation.score !== a.evaluation.score) {
        return b.evaluation.score - a.evaluation.score;
      }
      if (b.evaluation.matchedRoles.length !== a.evaluation.matchedRoles.length) {
        return b.evaluation.matchedRoles.length - a.evaluation.matchedRoles.length;
      }
      if (b.evaluation.matchedSkills.length !== a.evaluation.matchedSkills.length) {
        return b.evaluation.matchedSkills.length - a.evaluation.matchedSkills.length;
      }
      return a.company.name.localeCompare(b.company.name);
    });
}



