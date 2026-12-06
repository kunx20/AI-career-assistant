import {
  calculateRoadmapProgress,
  computeDeterministicAtsScore,
  combineAtsScore,
  rankCompaniesForCandidate,
} from './career-math';
import type { ResumeContent } from './schemas';
import type {
  UserContextData,
  ChatMessageRecord,
  CompanyRecord,
  RoadmapItemRecord,
} from '../types/career';

export const DEMO_RESUME_CONTENT: ResumeContent = {
  templateId: 'classic-executive',
  personal: {
    fullName: 'Asha Rao',
    email: 'asha.rao@example.com',
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedin: 'https://linkedin.com/in/asharao',
    github: 'https://github.com/asharao',
    targetRole: 'Full-Stack Software Engineer',
  },
  summary:
    'Full-Stack Software Engineer with 2 years of experience shipping React, TypeScript, and PostgreSQL web products. Focused on fast API response times, clean schema design, and reliable production deployments.',
  skills: [
    'TypeScript',
    'React',
    'Next.js',
    'Node.js',
    'PostgreSQL',
    'SQL',
    'REST APIs',
    'Tailwind CSS',
    'Git',
  ],
  experience: [
    {
      company: 'KiteWorks Labs',
      role: 'Software Engineer',
      duration: 'Jun 2024 – Present',
      bullets: [
        'Reduced checkout API p95 latency by 38% across 95k daily requests by adding composite PostgreSQL indexes.',
        'Built a reusable multi-step onboarding form in React and TypeScript used by 12 internal product flows.',
        'Authored automated integration tests that cut release regressions by 42%.',
      ],
    },
    {
      company: 'Veridian Digital',
      role: 'Software Engineering Intern',
      duration: 'Jan 2024 – May 2024',
      bullets: [
        'Implemented role-based reporting dashboards for 40+ enterprise accounts.',
        'Automated weekly CSV ingestion jobs with Node.js, saving 6 hours of manual analyst work each week.',
      ],
    },
  ],
  projects: [
    {
      name: 'PulseTrack Analytics',
      techStack: 'React, TypeScript, Express, PostgreSQL',
      description:
        'Built an event analytics workspace supporting real-time funnel queries and downloadable cohort reports across 50k weekly events.',
      link: 'https://github.com/asharao/pulsetrack',
    },
    {
      name: 'ATS Resume Formatter',
      techStack: 'Node.js, PDFKit, Zod',
      description:
        'Engineered a single-column PDF generator verified for linear ATS text extraction and schema-safe inputs.',
      link: 'https://github.com/asharao/ats-formatter',
    },
  ],
  education: [
    {
      institution: 'PES University, Bengaluru',
      degree: 'B.Tech in Computer Science & Engineering',
      year: '2024',
      score: '8.7 CGPA',
    },
  ],
  achievements: [
    'Winner, Smart India Hackathon 2023 (top 1% of 400 teams nationwide).',
    'Published 3 open-source TypeScript utilities with 180+ GitHub stars.',
  ],
};

const demoDet = computeDeterministicAtsScore(
  DEMO_RESUME_CONTENT,
  'Full-Stack Software Engineer'
);

const DEMO_ROADMAP_ITEMS: RoadmapItemRecord[] = [
  {
    id: 101,
    roadmapId: 1,
    phaseNumber: 1,
    phaseTitle: 'Phase 1: Backend Reliability & Testing',
    itemOrder: 1,
    title: 'Master PostgreSQL query plans (EXPLAIN ANALYZE) and indexing',
    description: 'Profile slow SQL joins and practice composite + partial indexes on realistic datasets.',
    status: 'COMPLETED',
    completedAt: '2026-11-20T10:00:00.000Z',
  },
  {
    id: 102,
    roadmapId: 1,
    phaseNumber: 1,
    phaseTitle: 'Phase 1: Backend Reliability & Testing',
    itemOrder: 2,
    title: 'Write end-to-end API & Playwright regression tests',
    description: 'Add automated integration tests covering auth boundaries, form validation, and error paths.',
    status: 'COMPLETED',
    completedAt: '2026-11-24T10:00:00.000Z',
  },
  {
    id: 103,
    roadmapId: 1,
    phaseNumber: 2,
    phaseTitle: 'Phase 2: Distributed Systems & Cloud Deployment',
    itemOrder: 1,
    title: 'Containerize a full-stack app with multi-stage Docker builds',
    description: 'Build a lean Node + PostgreSQL Docker setup with health checks and non-root execution.',
    status: 'IN_PROGRESS',
    completedAt: null,
  },
  {
    id: 104,
    roadmapId: 1,
    phaseNumber: 2,
    phaseTitle: 'Phase 2: Distributed Systems & Cloud Deployment',
    itemOrder: 2,
    title: 'Implement Redis caching and rate limiting for public APIs',
    description: 'Add token-bucket rate limits and cache-aside reads with clear TTL invalidation.',
    status: 'NOT_STARTED',
    completedAt: null,
  },
  {
    id: 105,
    roadmapId: 1,
    phaseNumber: 3,
    phaseTitle: 'Phase 3: System Design & Interview Readiness',
    itemOrder: 1,
    title: 'Document architecture trade-offs for 2 flagship portfolio projects',
    description: 'Write concise architecture READMEs covering data modeling, scaling bottlenecks, and failure handling.',
    status: 'NOT_STARTED',
    completedAt: null,
  },
  {
    id: 106,
    roadmapId: 1,
    phaseNumber: 3,
    phaseTitle: 'Phase 3: System Design & Interview Readiness',
    itemOrder: 2,
    title: 'Practice 6 full-stack system design & behavioral stories (STAR)',
    description: 'Prepare quantified stories highlighting latency wins, debugging incidents, and cross-team delivery.',
    status: 'NOT_STARTED',
    completedAt: null,
  },
];

export function createInitialDemoContext(seededCompanies: CompanyRecord[]): UserContextData {
  const now = new Date().toISOString();
  const resume = {
    id: 1,
    userId: 1,
    title: 'Asha Rao — Full-Stack Software Engineer',
    source: 'BUILT' as const,
    content: DEMO_RESUME_CONTENT,
    fileUrl: null,
    extractedText: null,
    createdAt: now,
    updatedAt: now,
  };

  const atsScore = combineAtsScore(demoDet.deterministicTotal, 84);

  const analysis = {
    id: 1,
    resumeId: 1,
    userId: 1,
    atsScore,
    modelName: 'gemini-4-hydrogen',
    createdAt: now,
    report: {
      structure: [
        'Clean single-column structure with linear section hierarchy.',
        'Full name and contact details sit on a compact, ATS-readable header.',
        'Experience bullets consistently lead with strong action verbs and measurable metrics.',
      ],
      missingKeywords: ['Docker', 'CI/CD', 'Redis', 'System Design', 'GraphQL', 'Cloud Run / AWS'],
      weakSections: [
        {
          section: 'Skills',
          issue: 'Missing containerization and cloud deployment tools commonly screened for mid-level Full-Stack roles.',
          priority: 'high' as const,
        },
        {
          section: 'Experience (Intern)',
          issue: 'First bullet lacks a quantified outcome (e.g., load time improvement or adoption rate).',
          priority: 'medium' as const,
        },
        {
          section: 'Education',
          issue: 'Relevant coursework is missing and date format could match experience entries.',
          priority: 'low' as const,
        },
      ],
      suggestions: [
        'Add Docker and CI/CD pipelines to Skills once you complete Phase 2 of your roadmap.',
        'Quantify the reporting dashboard impact at Veridian Digital (active users or query speedup).',
        'Include a brief live deployment URL alongside your GitHub link for PulseTrack Analytics.',
        'Tailor the opening summary with the exact target role keywords from each job posting.',
      ],
      rewrittenExamples: [
        {
          section: 'Experience — Veridian Digital',
          before: 'Implemented role-based reporting dashboards for 40+ enterprise accounts.',
          after:
            'Built role-based React and PostgreSQL reporting dashboards serving 40+ enterprise accounts, eliminating manual export requests.',
        },
        {
          section: 'Projects — PulseTrack Analytics',
          before: 'Built an event analytics workspace supporting real-time funnel queries and downloadable cohort reports across 50k weekly events.',
          after:
            'Architected a full-stack funnel analytics platform (React, TypeScript, PostgreSQL) processing 50k weekly events with sub-second cohort filtering.',
        },
      ],
      missingSkills: ['Docker', 'Redis Caching', 'CI/CD Pipelines', 'System Design'],
      deterministicBreakdown: {
        ...demoDet,
        aiRubricScore: 84,
      },
    },
  };

  const skillGap = {
    id: 1,
    userId: 1,
    resumeId: 1,
    targetRole: 'Full-Stack Software Engineer',
    existingSkills: ['TypeScript', 'React', 'Next.js', 'Node.js', 'PostgreSQL', 'SQL', 'REST APIs'],
    missingSkills: ['Docker', 'Redis Caching', 'CI/CD Pipelines', 'System Design'],
    recommendedSkills: ['Playwright Testing', 'OpenTelemetry Monitoring', 'Cloud Run / AWS ECS'],
    createdAt: now,
  };

  const ranked = rankCompaniesForCandidate(
    seededCompanies,
    DEMO_RESUME_CONTENT.skills,
    'Full-Stack Software Engineer'
  ).slice(0, 6);

  const suggestions = ranked.map((entry, idx) => ({
    id: idx + 1,
    companyId: entry.company.id,
    reason: entry.reason,
    createdAt: now,
    company: entry.company,
  }));

  return {
    profile: {
      id: 1,
      userId: 1,
      fullName: 'Asha Rao',
      phone: '+91 98765 43210',
      education: 'B.Tech Computer Science, PES University (2024)',
      skills: DEMO_RESUME_CONTENT.skills,
      experience: 'Software Engineer at KiteWorks Labs (2024–Present)',
      linkedin: 'https://linkedin.com/in/asharao',
      github: 'https://github.com/asharao',
      targetRole: 'Full-Stack Software Engineer',
    },
    resumes: [resume],
    latestResume: resume,
    latestAnalysis: analysis,
    latestSkillGap: skillGap,
    activeRoadmap: {
      id: 1,
      userId: 1,
      skillGapId: 1,
      status: 'ACTIVE',
      targetRole: 'Full-Stack Software Engineer',
      createdAt: now,
      items: DEMO_ROADMAP_ITEMS,
      progress: calculateRoadmapProgress(DEMO_ROADMAP_ITEMS),
    },
    companySuggestions: suggestions,
  };
}

export const INITIAL_DEMO_CHAT: ChatMessageRecord[] = [
  {
    id: 1,
    userId: 1,
    role: 'ASSISTANT',
    content:
      'Welcome back, Asha. Your latest Full-Stack Software Engineer resume is already strong on PostgreSQL latency metrics, and you are 33% through your roadmap. Ask me how to close your Docker and Redis skill gaps, tighten a resume bullet, or prepare for applications at matched companies.',
    createdAt: new Date().toISOString(),
  },
];

export const POPULAR_ROLES = [
  'Full-Stack Software Engineer',
  'Frontend Engineer',
  'Backend Engineer',
  'Data Analyst',
  'Data Scientist',
  'Product Manager',
  'DevOps / Cloud Engineer',
  'UI/UX Product Designer',
  'Business Analyst',
  'Digital Marketing Manager',
  'Financial Analyst',
  'Cybersecurity Analyst',
];
