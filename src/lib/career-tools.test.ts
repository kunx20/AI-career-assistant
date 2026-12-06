import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCareerGuideStarterPrompts,
  hasProfileResumeDrift,
  syncProfileIntoResumeContent,
} from './career-tools';
import type { ResumeContent } from './schemas';
import type { ProfileRecord, UserContextData } from '../types/career';

const BASE_RESUME: ResumeContent = {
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
  summary: 'Full-stack engineer building reliable TypeScript web apps.',
  skills: ['TypeScript', 'React', 'Node.js'],
  experience: [
    {
      company: 'KiteWorks',
      role: 'Software Engineer',
      duration: '2024 – Present',
      bullets: ['Built REST APIs for onboarding workflows.'],
    },
  ],
  projects: [
    {
      name: 'PulseMetrics',
      techStack: 'React, Node.js',
      description: 'Built an analytics dashboard for web teams.',
      link: 'https://github.com/asharao/pulsemetrics',
    },
  ],
  education: [
    {
      institution: 'PES University',
      degree: 'B.Tech Computer Science',
      year: '2024',
      score: '8.7 CGPA',
    },
  ],
  achievements: ['Smart India Hackathon Finalist'],
};

const BASE_PROFILE: ProfileRecord = {
  id: 1,
  userId: 1,
  fullName: 'Asha Rao',
  phone: '+91 98765 43210',
  targetRole: 'Full-Stack Software Engineer',
  education: 'B.Tech CS',
  skills: ['TypeScript', 'React', 'Node.js'],
  experience: '1 year',
  linkedin: 'https://linkedin.com/in/asharao',
  github: 'https://github.com/asharao',
};

test('hasProfileResumeDrift detects changed name, role, contact, and missing skills cleanly', () => {
  assert.deepEqual(hasProfileResumeDrift(BASE_PROFILE, BASE_RESUME), {
    hasDrift: false,
    changedFields: [],
  });

  const updatedProfile: ProfileRecord = {
    ...BASE_PROFILE,
    fullName: 'Asha Rao Sharma',
    phone: '+91 90000 11111',
    skills: ['TypeScript', 'Docker', 'Redis'],
  };

  const drift = hasProfileResumeDrift(updatedProfile, BASE_RESUME);
  assert.equal(drift.hasDrift, true);
  assert.deepEqual(drift.changedFields, ['Full Name', 'Phone', '2 skills']);
});

test('syncProfileIntoResumeContent merges profile details without losing existing resume sections', () => {
  const updatedProfile: ProfileRecord = {
    ...BASE_PROFILE,
    fullName: 'Asha Rao Sharma',
    targetRole: 'Backend Engineer',
    skills: ['TypeScript', 'Docker', 'Redis'],
  };

  const synced = syncProfileIntoResumeContent(updatedProfile, BASE_RESUME);
  assert.equal(synced.personal.fullName, 'Asha Rao Sharma');
  assert.equal(synced.personal.targetRole, 'Backend Engineer');
  assert.equal(synced.personal.email, 'asha.rao@example.com');
  assert.deepEqual(synced.skills, ['TypeScript', 'React', 'Node.js', 'Docker', 'Redis']);
  assert.equal(synced.experience[0].company, 'KiteWorks');
  assert.equal(synced.projects[0].name, 'PulseMetrics');
});

test('buildCareerGuideStarterPrompts derives 4 contextual Indian English prompts from live user context', () => {
  const ctx: UserContextData = {
    profile: BASE_PROFILE,
    resumes: [],
    latestResume: {
      id: 1,
      userId: 1,
      title: 'Asha Resume',
      source: 'BUILT',
      content: BASE_RESUME,
      fileUrl: null,
      extractedText: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    latestAnalysis: null,
    analysisHistory: [],
    latestSkillGap: {
      id: 1,
      userId: 1,
      resumeId: 1,
      targetRole: 'Backend Software Engineer',
      existingSkills: ['TypeScript'],
      missingSkills: ['Docker', 'System Design', 'Redis'],
      recommendedSkills: ['Playwright'],
      createdAt: '2026-01-01T00:00:00Z',
    },
    activeRoadmap: {
      id: 1,
      userId: 1,
      skillGapId: 1,
      status: 'ACTIVE',
      targetRole: 'Backend Software Engineer',
      createdAt: '2026-01-01T00:00:00Z',
      items: [
        {
          id: 10,
          roadmapId: 1,
          phaseNumber: 2,
          phaseTitle: 'Phase 2: Backend Scale',
          itemOrder: 1,
          title: 'Containerize full-stack app with Docker',
          description: 'Multi-stage builds',
          status: 'IN_PROGRESS',
          completedAt: null,
        },
      ],
      progress: {
        totalItems: 1,
        completedItems: 0,
        inProgressItems: 1,
        notStartedItems: 0,
        percentage: 0,
      },
    },
    companySuggestions: [],
  };

  const prompts = buildCareerGuideStarterPrompts(ctx);
  assert.equal(prompts.length, 4);
  assert.match(prompts[0], /Docker and System Design/i);
  assert.match(prompts[1], /PulseMetrics/i);
  assert.match(prompts[2], /Containerize full-stack app with Docker/i);
  assert.match(prompts[3], /Backend Software Engineer/i);
});
