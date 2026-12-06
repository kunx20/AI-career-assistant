import type { ResumeContent } from './schemas';
import type { ProfileRecord, UserContextData } from '../types/career';

export interface ProfileResumeDriftResult {
  hasDrift: boolean;
  changedFields: string[];
}

function norm(value: string | null | undefined): string {
  return (value ?? '').trim();
}

/**
 * Checks whether the user's saved Career Profile contains newer contact,
 * role, link, or skill details than the active Resume Builder draft.
 */
export function hasProfileResumeDrift(
  profile: ProfileRecord | null,
  content: ResumeContent
): ProfileResumeDriftResult {
  if (!profile) {
    return { hasDrift: false, changedFields: [] };
  }

  const changedFields: string[] = [];

  if (norm(profile.fullName) && norm(profile.fullName) !== norm(content.personal.fullName)) {
    changedFields.push('Full Name');
  }
  if (norm(profile.targetRole) && norm(profile.targetRole) !== norm(content.personal.targetRole)) {
    changedFields.push('Target Role');
  }
  if (norm(profile.phone) && norm(profile.phone) !== norm(content.personal.phone)) {
    changedFields.push('Phone');
  }
  if (norm(profile.linkedin) && norm(profile.linkedin) !== norm(content.personal.linkedin)) {
    changedFields.push('LinkedIn');
  }
  if (norm(profile.github) && norm(profile.github) !== norm(content.personal.github)) {
    changedFields.push('GitHub');
  }

  const existingSkills = new Set(content.skills.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const missingProfileSkills = (profile.skills ?? []).filter(
    (s) => s.trim() && !existingSkills.has(s.trim().toLowerCase())
  );
  if (missingProfileSkills.length > 0) {
    changedFields.push(
      missingProfileSkills.length === 1
        ? '1 skill'
        : `${missingProfileSkills.length} skills`
    );
  }

  return {
    hasDrift: changedFields.length > 0,
    changedFields,
  };
}

/**
 * Merges non-empty Career Profile details into a ResumeContent draft without
 * overwriting existing experience, projects, education, or resume-only skills.
 */
export function syncProfileIntoResumeContent(
  profile: ProfileRecord,
  content: ResumeContent
): ResumeContent {
  const existingSkillKeys = new Set(
    content.skills.map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  const mergedSkills = [...content.skills];

  for (const skill of profile.skills ?? []) {
    const cleaned = skill.trim();
    if (cleaned && !existingSkillKeys.has(cleaned.toLowerCase())) {
      existingSkillKeys.add(cleaned.toLowerCase());
      mergedSkills.push(cleaned);
    }
  }

  return {
    ...content,
    personal: {
      ...content.personal,
      fullName: norm(profile.fullName) || content.personal.fullName,
      targetRole: norm(profile.targetRole) || content.personal.targetRole,
      phone: norm(profile.phone) || content.personal.phone,
      linkedin: norm(profile.linkedin) || content.personal.linkedin,
      github: norm(profile.github) || content.personal.github,
    },
    skills: mergedSkills,
  };
}

/**
 * Builds 4 contextual starter prompts in natural Indian English based on the
 * user's live skill gaps, latest ATS weak areas, projects, and active roadmap.
 */
export function buildCareerGuideStarterPrompts(context: UserContextData): string[] {
  const targetRole =
    context.latestSkillGap?.targetRole ||
    context.activeRoadmap?.targetRole ||
    context.profile?.targetRole ||
    'my target role';

  const topGaps = (context.latestSkillGap?.missingSkills ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 2);

  const topWeakSection = context.latestAnalysis?.report.weakSections?.[0]?.section?.trim();
  const topProjectName = context.latestResume?.content.projects?.find((p) => p.name.trim())?.name.trim();
  const activeMilestone =
    context.activeRoadmap?.items.find((i) => i.status === 'IN_PROGRESS')?.title?.trim() ||
    context.activeRoadmap?.items.find((i) => i.status === 'NOT_STARTED')?.title?.trim();

  const prompt1 =
    topGaps.length >= 2
      ? `How can I quickly close my gaps in ${topGaps[0]} and ${topGaps[1]}?`
      : topGaps.length === 1
        ? `How can I quickly build practical skill in ${topGaps[0]}?`
        : 'How can I quickly close my top skill gaps?';

  const prompt2 = topProjectName
    ? `Improve my "${topProjectName}" project bullet for better ATS score`
    : topWeakSection
      ? `How can I strengthen my ${topWeakSection} section for ATS?`
      : 'Improve my latest project bullet for ATS';

  const formatShortTitle = (text: string, maxLen = 46): string => {
    if (text.length <= maxLen) return text;
    const cut = text.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim()}…`;
  };

  const prompt3 = activeMilestone
    ? `Give me a simple 7-day plan to finish "${formatShortTitle(activeMilestone)}"`
    : 'Give me a simple 7-day study plan for my active roadmap';

  const prompt4 = `How ready am I to apply for ${targetRole} roles right now?`;

  return [prompt1, prompt2, prompt3, prompt4];
}
