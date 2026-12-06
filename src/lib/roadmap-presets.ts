import type { RoadmapItemRecord, RoadmapRecord } from '../types/career';
import { calculateRoadmapProgress } from './career-math';

export interface RoleRoadmapPreset {
  id: string;
  roleTitle: string;
  category: string;
  timeline: string;
  summary: string;
  accentColor: string;
  phases: Array<{
    phaseNumber: number;
    phaseTitle: string;
    items: Array<{
      title: string;
      description: string;
    }>;
  }>;
}

export const ROLE_ROADMAP_PRESETS: RoleRoadmapPreset[] = [
  {
    id: 'fullstack',
    roleTitle: 'Full-Stack Software Engineer',
    category: 'Engineering',
    timeline: '8–10 weeks',
    summary: 'Bridge frontend architecture, relational APIs, container deployment, and system design interviews.',
    accentColor: '#1D4ED8',
    phases: [
      {
        phaseNumber: 1,
        phaseTitle: 'Phase 1: Core Foundations & API Reliability',
        items: [
          {
            title: 'Master TypeScript strict types and Zod validation boundaries',
            description: 'Enforce shared request/response contracts across frontend and Express/Next.js routes.',
          },
          {
            title: 'Optimize PostgreSQL indexing and relational query plans',
            description: 'Use EXPLAIN ANALYZE on real queries and eliminate N+1 reads on high-traffic endpoints.',
          },
        ],
      },
      {
        phaseNumber: 2,
        phaseTitle: 'Phase 2: Distributed Systems & Cloud Deployment',
        items: [
          {
            title: 'Containerize a full-stack app with multi-stage Docker builds',
            description: 'Write a production Dockerfile, docker-compose setup, and automated CI pipeline.',
          },
          {
            title: 'Implement Redis caching and rate limiting for public APIs',
            description: 'Benchmark p95 latency before and after caching to add real metrics to your resume.',
          },
        ],
      },
      {
        phaseNumber: 3,
        phaseTitle: 'Phase 3: System Design & Interview Readiness',
        items: [
          {
            title: 'Document architecture trade-offs for 2 flagship portfolio projects',
            description: 'Prepare 5-minute walkthroughs covering scaling bottlenecks, auth, and failure handling.',
          },
          {
            title: 'Complete 4 timed system design & coding mock sessions',
            description: 'Practice URL shortener, real-time notifications, and rate limiter designs aloud.',
          },
        ],
      },
    ],
  },
  {
    id: 'ai-ml',
    roleTitle: 'AI / ML Engineer',
    category: 'Artificial Intelligence',
    timeline: '10–12 weeks',
    summary: 'Move from prompt engineering to production RAG pipelines, model evaluation harnesses, and inference optimization.',
    accentColor: '#0F766E',
    phases: [
      {
        phaseNumber: 1,
        phaseTitle: 'Phase 1: Applied Python, Vectors & Data Pipelines',
        items: [
          {
            title: 'Build a clean hybrid search & embedding pipeline with pgvector',
            description: 'Combine BM25 keyword scoring with dense embeddings and measure retrieval recall@5.',
          },
          {
            title: 'Design deterministic JSON extraction workflows with schema validation',
            description: 'Add retry guards, prompt-injection delimiters, and latency/token cost instrumentation.',
          },
        ],
      },
      {
        phaseNumber: 2,
        phaseTitle: 'Phase 2: Evaluation Harnesses & Fine-Tuning',
        items: [
          {
            title: 'Create an automated golden-dataset eval suite for LLM outputs',
            description: 'Track hallucination rate, citation accuracy, and structured-output pass rate on every change.',
          },
          {
            title: 'Fine-tune or distill a task-specific small model with LoRA',
            description: 'Compare cost, latency, and quality against frontier APIs on a concrete benchmark.',
          },
        ],
      },
      {
        phaseNumber: 3,
        phaseTitle: 'Phase 3: Production Inference & Portfolio Proof',
        items: [
          {
            title: 'Deploy a streaming multi-step AI agent with tool-call observability',
            description: 'Log traces, guardrails, fallback paths, and p95 time-to-first-token metrics.',
          },
          {
            title: 'Publish an architecture write-up comparing RAG vs fine-tuning trade-offs',
            description: 'Demonstrate production engineering judgment rather than demo-only notebooks.',
          },
        ],
      },
    ],
  },
  {
    id: 'frontend',
    roleTitle: 'Senior Frontend Engineer',
    category: 'Engineering',
    timeline: '6–8 weeks',
    summary: 'Level up React performance profiling, accessible design systems, browser rendering internals, and E2E reliability.',
    accentColor: '#1E40AF',
    phases: [
      {
        phaseNumber: 1,
        phaseTitle: 'Phase 1: Browser Rendering & Performance Profiling',
        items: [
          {
            title: 'Eliminate layout thrash and unnecessary renders with React Profiler',
            description: 'Measure Core Web Vitals (LCP, INP, CLS) and cut bundle size with route splitting.',
          },
          {
            title: 'Build accessible keyboard-navigable UI primitives (WCAG AA)',
            description: 'Implement focus traps, ARIA live regions, and screen-reader-tested forms.',
          },
        ],
      },
      {
        phaseNumber: 2,
        phaseTitle: 'Phase 2: State Architecture & Automated Testing',
        items: [
          {
            title: 'Ship optimistic UI mutations with resilient error rollback',
            description: 'Handle race conditions, offline retries, and stale-while-revalidate caching cleanly.',
          },
          {
            title: 'Write Playwright end-to-end journeys covering critical user flows',
            description: 'Integrate headless browser tests into CI to prevent visual and functional regressions.',
          },
        ],
      },
      {
        phaseNumber: 3,
        phaseTitle: 'Phase 3: Frontend System Design Mastery',
        items: [
          {
            title: 'Architect a virtualized collaborative workspace or infinite feed',
            description: 'Document data normalization, conflict resolution, and accessibility decisions.',
          },
        ],
      },
    ],
  },
  {
    id: 'data-analyst',
    roleTitle: 'Data & Analytics Engineer',
    category: 'Data & BI',
    timeline: '6–8 weeks',
    summary: 'Turn raw event tables into executive-grade SQL models, dbt transformations, and decision-ready cohort dashboards.',
    accentColor: '#047857',
    phases: [
      {
        phaseNumber: 1,
        phaseTitle: 'Phase 1: Advanced SQL & Data Modeling',
        items: [
          {
            title: 'Write window-function retention cohorts and funnel conversion SQL',
            description: 'Model star schemas cleanly with CTEs, partitioning, and data-quality assertions.',
          },
          {
            title: 'Build a modular transformation project using dbt conventions',
            description: 'Separate staging, intermediate, and mart models with automated freshness tests.',
          },
        ],
      },
      {
        phaseNumber: 2,
        phaseTitle: 'Phase 2: Experimentation & Product Metrics',
        items: [
          {
            title: 'Run an end-to-end A/B test analysis with statistical significance checks',
            description: 'Calculate sample size, guardrail metrics, and communicate business impact clearly.',
          },
          {
            title: 'Design a crisp executive KPI dashboard with clear metric definitions',
            description: 'Avoid vanity charts—pair every metric with an actionable owner and anomaly trigger.',
          },
        ],
      },
      {
        phaseNumber: 3,
        phaseTitle: 'Phase 3: Case Studies & Stakeholder Storytelling',
        items: [
          {
            title: 'Present 2 business case studies linking SQL insights to revenue or retention',
            description: 'Practice translating ambiguous product questions into structured analytical memos.',
          },
        ],
      },
    ],
  },
  {
    id: 'product-manager',
    roleTitle: 'Product Manager',
    category: 'Product',
    timeline: '6–8 weeks',
    summary: 'Sharpen discovery interviews, crisp PRDs, funnel prioritization, and cross-functional launch execution.',
    accentColor: '#9A3412',
    phases: [
      {
        phaseNumber: 1,
        phaseTitle: 'Phase 1: User Discovery & Problem Framing',
        items: [
          {
            title: 'Conduct 5 structured customer discovery interviews and synthesize insights',
            description: 'Map recurring friction points into ranked opportunity trees tied to business goals.',
          },
          {
            title: 'Write a 2-page decision-grade PRD with clear non-goals and success metrics',
            description: 'Include edge cases, rollout phases, and instrumentation events before engineering starts.',
          },
        ],
      },
      {
        phaseNumber: 2,
        phaseTitle: 'Phase 2: Metrics, Experimentation & Prioritization',
        items: [
          {
            title: 'Define a North Star metric tree and quarterly roadmap trade-offs',
            description: 'Justify what you cut using impact-vs-effort models and funnel drop-off evidence.',
          },
          {
            title: 'Design a phased beta launch and post-launch retrospective template',
            description: 'Track adoption cohorts, support tickets, and activation lift across weeks 1–4.',
          },
        ],
      },
      {
        phaseNumber: 3,
        phaseTitle: 'Phase 3: Product Sense & Execution Interviews',
        items: [
          {
            title: 'Rehearse 6 product sense, root-cause metric drop, and strategy cases',
            description: 'Structure every answer clearly around user segment, pain, solution, and trade-offs.',
          },
        ],
      },
    ],
  },
  {
    id: 'devops-cloud',
    roleTitle: 'DevOps & Cloud Engineer',
    category: 'Infrastructure',
    timeline: '8–10 weeks',
    summary: 'Master Infrastructure as Code, zero-downtime CI/CD pipelines, Kubernetes reliability, and incident observability.',
    accentColor: '#334155',
    phases: [
      {
        phaseNumber: 1,
        phaseTitle: 'Phase 1: Containers, Linux & IaC Foundations',
        items: [
          {
            title: 'Provision reproducible cloud infrastructure with Terraform modules',
            description: 'Manage remote state, least-privilege IAM roles, and isolated staging/prod environments.',
          },
          {
            title: 'Harden multi-stage container images and automate vulnerability scanning',
            description: 'Use non-root users, minimal base images, and pinned dependency digests.',
          },
        ],
      },
      {
        phaseNumber: 2,
        phaseTitle: 'Phase 2: CI/CD, Observability & SRE Practices',
        items: [
          {
            title: 'Build a blue/green or canary deployment pipeline with automated rollback',
            description: 'Gate production promotion on health checks, smoke tests, and error-rate thresholds.',
          },
          {
            title: 'Instrument structured logs, Prometheus metrics, and SLO burn-rate alerts',
            description: 'Create clean runbooks for database saturation, memory leaks, and latency spikes.',
          },
        ],
      },
      {
        phaseNumber: 3,
        phaseTitle: 'Phase 3: Architecture & Incident Readiness',
        items: [
          {
            title: 'Run a game-day failure drill and publish a blameless postmortem',
            description: 'Document MTTR improvements and concrete reliability safeguards for interviews.',
          },
        ],
      },
    ],
  },
];

export interface CareerStageInfo {
  stageName: string;
  stageIndex: number; // 1..4
  encouragement: string;
}

export function getCareerStage(percentage: number): CareerStageInfo {
  if (percentage >= 85) {
    return {
      stageName: 'Interview Ready',
      stageIndex: 4,
      encouragement: 'Your roadmap foundation is strong—focus on mock sessions and active applications.',
    };
  }
  if (percentage >= 50) {
    return {
      stageName: 'Production Builder',
      stageIndex: 3,
      encouragement: 'Over halfway there—ship portfolio proof for the remaining milestones.',
    };
  }
  if (percentage >= 20) {
    return {
      stageName: 'Core Practitioner',
      stageIndex: 2,
      encouragement: 'Solid momentum—keep converting active steps into measurable resume bullets.',
    };
  }
  return {
    stageName: 'Foundation Starter',
    stageIndex: 1,
    encouragement: 'Pick your first milestone below and build steady weekly momentum.',
  };
}

export function getNextFocusMilestone(items: RoadmapItemRecord[]): RoadmapItemRecord | null {
  const ordered = [...items].sort((a, b) =>
    a.phaseNumber !== b.phaseNumber ? a.phaseNumber - b.phaseNumber : a.itemOrder - b.itemOrder
  );
  return (
    ordered.find((i) => i.status === 'IN_PROGRESS') ??
    ordered.find((i) => i.status === 'NOT_STARTED') ??
    null
  );
}

export function buildRoadmapFromPreset(preset: RoleRoadmapPreset): RoadmapRecord {
  let idCounter = 5000 + preset.id.length * 100;
  const items: RoadmapItemRecord[] = [];
  for (const phase of preset.phases) {
    phase.items.forEach((step, idx) => {
      idCounter += 1;
      items.push({
        id: idCounter,
        roadmapId: 200,
        phaseNumber: phase.phaseNumber,
        phaseTitle: phase.phaseTitle,
        itemOrder: idx + 1,
        title: step.title,
        description: step.description,
        status: phase.phaseNumber === 1 && idx === 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
        completedAt: null,
      });
    });
  }

  return {
    id: 200,
    userId: 1,
    skillGapId: null,
    status: 'ACTIVE',
    targetRole: preset.roleTitle,
    createdAt: new Date().toISOString(),
    items,
    progress: calculateRoadmapProgress(items),
  };
}
