import type { ResumeContent } from './schemas.ts';

export interface RewriteSuggestion {
  section: string;
  before: string;
  after: string;
}

export type QuickEditSectionKey =
  | 'summary'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'achievements';

export interface ApplyRewriteResult {
  content: ResumeContent;
  changed: boolean;
  appliedTarget: string;
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapScore(a: string, b: string): number {
  const tokensA = new Set(
    normalizeForMatch(a)
      .split(' ')
      .filter((t) => t.length >= 3)
  );
  const tokensB = new Set(
    normalizeForMatch(b)
      .split(' ')
      .filter((t) => t.length >= 3)
  );
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) shared += 1;
  }
  return shared / Math.max(tokensA.size, tokensB.size);
}

/**
 * Checks whether a skill or keyword is already present in the resume's skills list
 * using case-insensitive normalized comparison.
 */
export function hasSkillInResume(content: ResumeContent, skill: string): boolean {
  const target = normalizeForMatch(skill);
  if (!target) return false;
  return content.skills.some((existing) => normalizeForMatch(existing) === target);
}

/**
 * Immutably adds or removes a skill/keyword in resume.content.skills.
 */
export function toggleSkillInResume(
  content: ResumeContent,
  skill: string
): { content: ResumeContent; added: boolean } {
  const cleaned = skill.trim();
  if (!cleaned) {
    return { content, added: false };
  }
  const target = normalizeForMatch(cleaned);
  const exists = content.skills.some((s) => normalizeForMatch(s) === target);
  if (exists) {
    return {
      content: {
        ...content,
        skills: content.skills.filter((s) => normalizeForMatch(s) !== target),
      },
      added: false,
    };
  }
  return {
    content: {
      ...content,
      skills: [...content.skills, cleaned],
    },
    added: true,
  };
}

/**
 * Immutably adds multiple missing skills/keywords with case-insensitive deduplication.
 */
export function addSkillsToResume(
  content: ResumeContent,
  skillsToAdd: string[]
): { content: ResumeContent; addedCount: number } {
  const seen = new Set(content.skills.map((s) => normalizeForMatch(s)));
  const nextSkills = [...content.skills];
  let addedCount = 0;

  for (const raw of skillsToAdd) {
    const cleaned = raw.trim();
    const key = normalizeForMatch(cleaned);
    if (!cleaned || !key || seen.has(key)) continue;
    seen.add(key);
    nextSkills.push(cleaned);
    addedCount += 1;
  }

  if (addedCount === 0) {
    return { content, addedCount: 0 };
  }

  return {
    content: {
      ...content,
      skills: nextSkills,
    },
    addedCount,
  };
}

/**
 * Checks whether a rewrite's `after` text is already applied inside the resume.
 */
export function isRewriteAppliedToResume(
  content: ResumeContent,
  afterText: string
): boolean {
  const target = normalizeForMatch(afterText);
  if (!target) return false;

  if (normalizeForMatch(content.summary) === target) return true;
  if (
    content.experience.some((exp) =>
      exp.bullets.some((b) => normalizeForMatch(b) === target)
    )
  ) {
    return true;
  }
  if (
    content.projects.some(
      (proj) => normalizeForMatch(proj.description) === target
    )
  ) {
    return true;
  }
  if (content.achievements.some((a) => normalizeForMatch(a) === target)) {
    return true;
  }
  return false;
}

function matchExplicitSection(text: string): QuickEditSectionKey | null {
  const lower = text.toLowerCase();
  if (/\bsummar(y|ies)\b|\bheadline\b|\bprofile\b|\bopening\b/.test(lower)) {
    return 'summary';
  }
  if (/\bskills?\b|\bkeywords?\b|\bstack\b|\btools?\b|\btechnolog/.test(lower)) {
    return 'skills';
  }
  if (
    /\beducation\b|\bdegrees?\b|\buniversity\b|\bcollege\b|\bcgpa\b|\bgpa\b|\bcoursework\b|\bacademic\b|\bgraduat/.test(
      lower
    )
  ) {
    return 'education';
  }
  if (/\bprojects?\b|\bportfolio\b|\bgithub\b|\brepo(s|sitory|sitories)?\b|\bdemo\b/.test(lower)) {
    return 'projects';
  }
  if (/\bachievements?\b|\bcertif|\bawards?\b|\bhonors?\b/.test(lower)) {
    return 'achievements';
  }
  if (/\bexperience\b|\bemployment\b|\bwork history\b|\bintern(ship)?\b/.test(lower)) {
    return 'experience';
  }
  return null;
}

/**
 * Infers which resume section a suggestion or weak-section label refers to.
 * When `fallbackText` is provided (e.g. a weak section's issue description),
 * an explicit match on `text` (the section title) always takes priority.
 */
export function inferSectionTarget(text: string, fallbackText?: string): QuickEditSectionKey {
  const primaryMatch = matchExplicitSection(text);
  if (primaryMatch) return primaryMatch;
  if (fallbackText) {
    const fallbackMatch = matchExplicitSection(fallbackText);
    if (fallbackMatch) return fallbackMatch;
  }
  return 'experience';
}

/**
 * Immutably applies a Before & After rewrite directly into the matching field
 * of `ResumeContent` (Summary, Experience bullet, Project description, or Achievement).
 *
 * Strategy:
 * 1. Exact/normalized match on `before` across Summary, Experience bullets,
 *    Project descriptions, and Achievements.
 * 2. Fuzzy token-overlap match (>= 0.45) on `before` within the resume.
 * 3. Section-hint fallback using `rewrite.section` (e.g. "Summary",
 *    "Experience — Veridian Digital", "Projects — PulseTrack Analytics").
 */
export function applyRewriteToResume(
  content: ResumeContent,
  rewrite: RewriteSuggestion
): ApplyRewriteResult {
  const afterTrimmed = rewrite.after.trim();
  const beforeNorm = normalizeForMatch(rewrite.before);
  const sectionLower = rewrite.section.toLowerCase();

  if (!afterTrimmed) {
    return { content, changed: false, appliedTarget: 'No text provided' };
  }

  // 1. Exact normalized match on `before` across all text fields
  if (beforeNorm) {
    if (normalizeForMatch(content.summary) === beforeNorm) {
      return {
        content: { ...content, summary: afterTrimmed },
        changed: content.summary.trim() !== afterTrimmed,
        appliedTarget: 'Summary',
      };
    }

    for (let eIdx = 0; eIdx < content.experience.length; eIdx += 1) {
      const exp = content.experience[eIdx];
      const bIdx = exp.bullets.findIndex((b) => normalizeForMatch(b) === beforeNorm);
      if (bIdx !== -1) {
        const nextExperience = content.experience.map((item, idx) =>
          idx === eIdx
            ? {
                ...item,
                bullets: item.bullets.map((b, j) => (j === bIdx ? afterTrimmed : b)),
              }
            : item
        );
        return {
          content: { ...content, experience: nextExperience },
          changed: exp.bullets[bIdx].trim() !== afterTrimmed,
          appliedTarget: `Experience · ${exp.company}`,
        };
      }
    }

    for (let pIdx = 0; pIdx < content.projects.length; pIdx += 1) {
      const proj = content.projects[pIdx];
      if (normalizeForMatch(proj.description) === beforeNorm) {
        const nextProjects = content.projects.map((item, idx) =>
          idx === pIdx ? { ...item, description: afterTrimmed } : item
        );
        return {
          content: { ...content, projects: nextProjects },
          changed: proj.description.trim() !== afterTrimmed,
          appliedTarget: `Projects · ${proj.name}`,
        };
      }
    }

    const achIdx = content.achievements.findIndex(
      (a) => normalizeForMatch(a) === beforeNorm
    );
    if (achIdx !== -1) {
      const nextAchievements = content.achievements.map((a, idx) =>
        idx === achIdx ? afterTrimmed : a
      );
      return {
        content: { ...content, achievements: nextAchievements },
        changed: content.achievements[achIdx].trim() !== afterTrimmed,
        appliedTarget: 'Achievements',
      };
    }
  }

  // 2. Section-targeted + fuzzy matching fallback
  const inferred = inferSectionTarget(rewrite.section);

  if (inferred === 'summary' || sectionLower.includes('summary')) {
    return {
      content: { ...content, summary: afterTrimmed },
      changed: content.summary.trim() !== afterTrimmed,
      appliedTarget: 'Summary',
    };
  }

  if (
    (inferred === 'projects' || sectionLower.includes('project')) &&
    content.projects.length > 0
  ) {
    let bestIdx = content.projects.findIndex(
      (p) => p.name && sectionLower.includes(p.name.toLowerCase())
    );
    if (bestIdx === -1 && beforeNorm) {
      let bestScore = 0;
      content.projects.forEach((p, idx) => {
        const score = tokenOverlapScore(p.description, rewrite.before);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });
    }
    if (bestIdx === -1) bestIdx = 0;
    const targetProject = content.projects[bestIdx];
    const nextProjects = content.projects.map((p, idx) =>
      idx === bestIdx ? { ...p, description: afterTrimmed } : p
    );
    return {
      content: { ...content, projects: nextProjects },
      changed: targetProject.description.trim() !== afterTrimmed,
      appliedTarget: `Projects · ${targetProject.name}`,
    };
  }

  if (inferred === 'achievements' || sectionLower.includes('achievement')) {
    if (content.achievements.length > 0 && beforeNorm) {
      let bestIdx = -1;
      let bestScore = 0.35;
      content.achievements.forEach((a, idx) => {
        const score = tokenOverlapScore(a, rewrite.before);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });
      if (bestIdx !== -1) {
        const nextAchievements = content.achievements.map((a, idx) =>
          idx === bestIdx ? afterTrimmed : a
        );
        return {
          content: { ...content, achievements: nextAchievements },
          changed: content.achievements[bestIdx].trim() !== afterTrimmed,
          appliedTarget: 'Achievements',
        };
      }
    }
    const alreadyExists = content.achievements.some(
      (a) => normalizeForMatch(a) === normalizeForMatch(afterTrimmed)
    );
    return {
      content: alreadyExists
        ? content
        : { ...content, achievements: [...content.achievements, afterTrimmed] },
      changed: !alreadyExists,
      appliedTarget: 'Achievements',
    };
  }

  // Experience fuzzy match (by company/role hint or bullet similarity)
  if (content.experience.length > 0) {
    let expIdx = content.experience.findIndex(
      (exp) =>
        (exp.company && sectionLower.includes(exp.company.toLowerCase())) ||
        (exp.role && sectionLower.includes(exp.role.toLowerCase()))
    );

    let bestBulletIdx = -1;
    let bestBulletScore = 0.35;

    if (expIdx !== -1) {
      content.experience[expIdx].bullets.forEach((b, bIdx) => {
        const score = tokenOverlapScore(b, rewrite.before);
        if (score > bestBulletScore) {
          bestBulletScore = score;
          bestBulletIdx = bIdx;
        }
      });
    } else if (beforeNorm) {
      content.experience.forEach((exp, eIdx) => {
        exp.bullets.forEach((b, bIdx) => {
          const score = tokenOverlapScore(b, rewrite.before);
          if (score > bestBulletScore) {
            bestBulletScore = score;
            expIdx = eIdx;
            bestBulletIdx = bIdx;
          }
        });
      });
    }

    if (expIdx === -1) expIdx = 0;
    const targetExp = content.experience[expIdx];

    const nextBullets =
      bestBulletIdx !== -1
        ? targetExp.bullets.map((b, idx) => (idx === bestBulletIdx ? afterTrimmed : b))
        : targetExp.bullets.some(
              (b) => normalizeForMatch(b) === normalizeForMatch(afterTrimmed)
            )
          ? targetExp.bullets
          : [...targetExp.bullets, afterTrimmed];

    const nextExperience = content.experience.map((exp, idx) =>
      idx === expIdx ? { ...exp, bullets: nextBullets } : exp
    );

    return {
      content: { ...content, experience: nextExperience },
      changed:
        bestBulletIdx !== -1
          ? targetExp.bullets[bestBulletIdx].trim() !== afterTrimmed
          : nextBullets.length !== targetExp.bullets.length,
      appliedTarget: `Experience · ${targetExp.company}`,
    };
  }

  // Final fallback: update Summary if experience is empty
  return {
    content: { ...content, summary: afterTrimmed },
    changed: content.summary.trim() !== afterTrimmed,
    appliedTarget: 'Summary',
  };
}
