export interface ProfileFormFields {
  fullName: string;
  phone: string;
  targetRole: string;
  education: string;
  skillsText: string;
  experience: string;
  linkedin: string;
  github: string;
}

export type ProfileFieldErrors = Partial<Record<keyof ProfileFormFields, string>>;

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

function isValidPhone(raw: string): boolean {
  const cleaned = raw.replace(/[\s\-().]/g, '');
  return /^\+?[0-9]{7,15}$/.test(cleaned);
}

/**
 * Validates Career Profile inputs and returns polite, simple Indian English messages.
 */
export function validateProfileForm(fields: ProfileFormFields): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};

  if (!fields.fullName.trim()) {
    errors.fullName = 'Please enter your full name.';
  }

  if (!fields.targetRole.trim()) {
    errors.targetRole = 'Please enter your target role so we can tailor your roadmap and matches.';
  }

  const trimmedPhone = fields.phone.trim();
  if (trimmedPhone && !isValidPhone(trimmedPhone)) {
    errors.phone = 'Please enter a valid phone number (for example, +91 98765 43210).';
  }

  const trimmedLinkedin = fields.linkedin.trim();
  if (trimmedLinkedin && !isValidHttpUrl(trimmedLinkedin)) {
    errors.linkedin = 'Please enter a valid LinkedIn link starting with https://';
  }

  const trimmedGithub = fields.github.trim();
  if (trimmedGithub && !isValidHttpUrl(trimmedGithub)) {
    errors.github = 'Please enter a valid GitHub or portfolio link starting with https://';
  }

  return errors;
}

export interface ProfileCompletenessResult {
  percentage: number;
  completedCount: number;
  totalCount: number;
  items: Array<{ label: string; done: boolean }>;
}

/**
 * Computes deterministic profile completeness percentage and checklist.
 */
export function computeProfileCompleteness(fields: ProfileFormFields): ProfileCompletenessResult {
  const skillsList = fields.skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const items = [
    { label: 'Full name', done: fields.fullName.trim().length > 0 },
    { label: 'Target role', done: fields.targetRole.trim().length > 0 },
    { label: 'Core skills', done: skillsList.length > 0 },
    { label: 'Education summary', done: fields.education.trim().length > 0 },
    { label: 'Experience overview', done: fields.experience.trim().length > 0 },
    { label: 'Phone number', done: fields.phone.trim().length > 0 },
    {
      label: 'LinkedIn or portfolio link',
      done: fields.linkedin.trim().length > 0 || fields.github.trim().length > 0,
    },
  ];

  const completedCount = items.filter((item) => item.done).length;
  const totalCount = items.length;
  const percentage = Math.round((completedCount / totalCount) * 100);

  return { percentage, completedCount, totalCount, items };
}

/**
 * Formats verbose roadmap phase titles like "PHASE 2: DISTRIBUTED SYSTEMS..." into compact "Phase 2".
 */
export function formatShortPhaseLabel(phaseTitle: string, phaseNumber?: number): string {
  if (typeof phaseNumber === 'number' && Number.isFinite(phaseNumber) && phaseNumber > 0) {
    return `Phase ${phaseNumber}`;
  }
  const match = phaseTitle.match(/phase\s*(\d+)/i);
  if (match) {
    return `Phase ${match[1]}`;
  }
  const trimmed = phaseTitle.trim();
  return trimmed.length > 16 ? `${trimmed.slice(0, 15)}…` : trimmed || 'Phase 1';
}
