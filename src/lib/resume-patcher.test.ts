import test from 'node:test';
import assert from 'node:assert/strict';
import type { ResumeContent } from './schemas.ts';
import {
  addSkillsToResume,
  applyRewriteToResume,
  hasSkillInResume,
  inferSectionTarget,
  isRewriteAppliedToResume,
  toggleSkillInResume,
} from './resume-patcher.ts';

function makeSampleResume(): ResumeContent {
  return {
    templateId: 'classic-executive',
    personal: {
      fullName: 'Asha Rao',
      email: 'asha@example.com',
      phone: '+91 98765 43210',
      location: 'Bengaluru',
      linkedin: 'https://linkedin.com/in/asharao',
      github: 'https://github.com/asharao',
      targetRole: 'Full-Stack Software Engineer',
    },
    summary: 'Full-Stack Software Engineer focused on TypeScript, React, and PostgreSQL.',
    skills: ['TypeScript', 'React', 'PostgreSQL'],
    experience: [
      {
        company: 'KiteWorks Labs',
        role: 'Software Engineer',
        duration: '2024 – Present',
        bullets: [
          'Built multi-tenant analytics endpoints reducing p95 latency by 38%.',
        ],
      },
      {
        company: 'Veridian Digital',
        role: 'Software Engineering Intern',
        duration: '2023 – 2024',
        bullets: [
          'Implemented role-based reporting dashboards for 40+ enterprise accounts.',
          'Automated nightly CSV ingestion pipelines in Node.js.',
        ],
      },
    ],
    projects: [
      {
        name: 'PulseTrack Analytics',
        techStack: 'React, TypeScript, PostgreSQL',
        description:
          'Built an event analytics workspace supporting real-time funnel queries across 50k weekly events.',
        link: 'https://github.com/asharao/pulsetrack',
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
    achievements: ['Winner, Smart India Hackathon 2023.'],
  };
}

test('toggleSkillInResume adds and removes skills with case-insensitive matching', () => {
  const base = makeSampleResume();
  assert.equal(hasSkillInResume(base, 'react'), true);
  assert.equal(hasSkillInResume(base, 'Docker'), false);

  const added = toggleSkillInResume(base, 'Docker');
  assert.equal(added.added, true);
  assert.equal(hasSkillInResume(added.content, 'docker'), true);
  assert.equal(base.skills.length, 3, 'does not mutate original resume');

  const removed = toggleSkillInResume(added.content, 'docker');
  assert.equal(removed.added, false);
  assert.equal(hasSkillInResume(removed.content, 'Docker'), false);
  assert.deepEqual(removed.content.skills, base.skills);
});

test('addSkillsToResume deduplicates existing and repeated skills', () => {
  const base = makeSampleResume();
  const res = addSkillsToResume(base, ['TypeScript', 'Docker', 'docker', 'CI/CD', 'Redis']);
  assert.equal(res.addedCount, 3);
  assert.deepEqual(res.content.skills, ['TypeScript', 'React', 'PostgreSQL', 'Docker', 'CI/CD', 'Redis']);
});

test('applyRewriteToResume replaces exact matching Experience bullet cleanly', () => {
  const base = makeSampleResume();
  const afterBullet =
    'Built role-based React and PostgreSQL reporting dashboards serving 40+ enterprise accounts, eliminating manual export requests.';

  const res = applyRewriteToResume(base, {
    section: 'Experience — Veridian Digital',
    before: 'Implemented role-based reporting dashboards for 40+ enterprise accounts.',
    after: afterBullet,
  });

  assert.equal(res.changed, true);
  assert.equal(res.appliedTarget, 'Experience · Veridian Digital');
  assert.equal(res.content.experience[1].bullets[0], afterBullet);
  assert.equal(
    res.content.experience[1].bullets[1],
    'Automated nightly CSV ingestion pipelines in Node.js.'
  );
  assert.equal(isRewriteAppliedToResume(res.content, afterBullet), true);
  assert.equal(
    base.experience[1].bullets[0],
    'Implemented role-based reporting dashboards for 40+ enterprise accounts.',
    'original content remains immutable'
  );
});

test('applyRewriteToResume replaces Project description and Summary accurately', () => {
  const base = makeSampleResume();
  const newProjectDesc =
    'Architected a full-stack funnel analytics platform (React, TypeScript, PostgreSQL) processing 50k weekly events with sub-second cohort filtering.';

  const projRes = applyRewriteToResume(base, {
    section: 'Projects — PulseTrack Analytics',
    before:
      'Built an event analytics workspace supporting real-time funnel queries across 50k weekly events.',
    after: newProjectDesc,
  });
  assert.equal(projRes.changed, true);
  assert.equal(projRes.appliedTarget, 'Projects · PulseTrack Analytics');
  assert.equal(projRes.content.projects[0].description, newProjectDesc);

  const summaryAfter =
    'Full-Stack Software Engineer specializing in TypeScript, React, Node.js, and PostgreSQL with proven production latency wins.';
  const sumRes = applyRewriteToResume(projRes.content, {
    section: 'Summary',
    before: 'Different placeholder before text',
    after: summaryAfter,
  });
  assert.equal(sumRes.changed, true);
  assert.equal(sumRes.appliedTarget, 'Summary');
  assert.equal(sumRes.content.summary, summaryAfter);
});

test('inferSectionTarget maps suggestion text to the right resume section', () => {
  assert.equal(inferSectionTarget('Tailor the opening summary with target keywords'), 'summary');
  assert.equal(inferSectionTarget('Add Docker and CI/CD pipelines to Skills'), 'skills');
  assert.equal(inferSectionTarget('education No GPA or relevant coursework; dates are formatted inconsistently'), 'education');
  assert.equal(inferSectionTarget('Add CGPA and university graduation year'), 'education');
  assert.equal(inferSectionTarget('Include a live demo link for your flagship project'), 'projects');
  assert.equal(inferSectionTarget('Add AWS certification to achievements'), 'achievements');
  assert.equal(inferSectionTarget('Quantify reporting dashboard impact at Veridian Digital'), 'experience');
});
