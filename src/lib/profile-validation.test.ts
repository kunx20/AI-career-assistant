import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeProfileCompleteness,
  formatShortPhaseLabel,
  validateProfileForm,
} from './profile-validation';

test('validateProfileForm enforces required fields and validates phone and URLs in plain Indian English', () => {
  const emptyErrors = validateProfileForm({
    fullName: '',
    phone: '123',
    targetRole: '   ',
    education: '',
    skillsText: '',
    experience: '',
    linkedin: 'linkedin.com/in/asha',
    github: 'not-a-url',
  });

  assert.ok(emptyErrors.fullName);
  assert.ok(emptyErrors.targetRole);
  assert.ok(emptyErrors.phone);
  assert.ok(emptyErrors.linkedin);
  assert.ok(emptyErrors.github);

  const validErrors = validateProfileForm({
    fullName: 'Asha Rao',
    phone: '+91 98765 43210',
    targetRole: 'Full-Stack Software Engineer',
    education: 'B.Tech CSE',
    skillsText: 'TypeScript, React',
    experience: '2 years building web applications',
    linkedin: 'https://linkedin.com/in/asha-rao',
    github: 'https://github.com/asha-rao',
  });

  assert.deepEqual(validErrors, {});
});

test('computeProfileCompleteness calculates exact percentage across 7 fields', () => {
  const full = computeProfileCompleteness({
    fullName: 'Asha Rao',
    phone: '+91 98765 43210',
    targetRole: 'Software Engineer',
    education: 'B.Tech',
    skillsText: 'React, Node.js',
    experience: 'Built full-stack apps',
    linkedin: 'https://linkedin.com/in/asha',
    github: '',
  });
  assert.equal(full.percentage, 100);
  assert.equal(full.completedCount, 7);

  const partial = computeProfileCompleteness({
    fullName: 'Asha Rao',
    phone: '',
    targetRole: 'Software Engineer',
    education: '',
    skillsText: '',
    experience: '',
    linkedin: '',
    github: '',
  });
  assert.equal(partial.completedCount, 2);
  assert.equal(partial.percentage, Math.round((2 / 7) * 100));
});

test('formatShortPhaseLabel compresses verbose phase headers to compact Phase N badges', () => {
  assert.equal(formatShortPhaseLabel('PHASE 2: DISTRIBUTED SYSTEMS & CLOUD DEPLOYMENT', 2), 'Phase 2');
  assert.equal(formatShortPhaseLabel('Phase 3 — System Design'), 'Phase 3');
  assert.equal(formatShortPhaseLabel('Core Foundations'), 'Core Foundations');
});
