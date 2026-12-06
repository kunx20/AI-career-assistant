import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  profiles,
  resumes,
  resumeAnalyses,
  skillGapAnalyses,
  roadmaps,
  roadmapItems,
  companySuggestions,
  companies,
} from '../../src/db/schema.ts';
import { calculateRoadmapProgress } from '../../src/lib/career-math.ts';
import { withTransientDbRetry } from '../../src/lib/db-retry.ts';
import { isMongoProviderActive } from '../../src/db/provider.ts';
import { mongoBuildUserContext } from '../../src/db/mongo-repo.ts';
import { measurePerformance } from './performance-diagnostics.ts';
import { logger } from './logger.ts';

/**
 * Central User Context Builder (per Phase 0 Architecture).
 * Gathers Profile, latest Resume, latest Analysis, latest Skill Gap,
 * active Roadmap with code-computed Progress %, and Company Suggestions.
 * Every AI workflow (W3-W7) uses this unified context.
 */
export async function buildUserContext(userId: number) {
  try {
    if (isMongoProviderActive()) {
      return await mongoBuildUserContext(userId);
    }

    return await withTransientDbRetry(async () => {
      const [profile] = await measurePerformance('context.postgres.profile_read', () =>
        db
          .select()
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1)
      );

      const userResumes = await measurePerformance('context.postgres.resumes_read', () =>
        db
          .select()
          .from(resumes)
          .where(eq(resumes.userId, userId))
          .orderBy(desc(resumes.createdAt))
      );

      const latestResume = userResumes[0] ?? null;

      const [latestAnalysis] = latestResume
        ? await measurePerformance('context.postgres.latest_resume_analysis_read', () =>
            db
              .select()
              .from(resumeAnalyses)
              .where(
                and(
                  eq(resumeAnalyses.resumeId, latestResume.id),
                  eq(resumeAnalyses.userId, userId)
                )
              )
              .orderBy(desc(resumeAnalyses.createdAt))
              .limit(1)
          )
        : [];

      const [latestSkillGap] = await measurePerformance(
        'context.postgres.latest_skill_gap_read',
        () =>
          db
            .select()
            .from(skillGapAnalyses)
            .where(eq(skillGapAnalyses.userId, userId))
            .orderBy(desc(skillGapAnalyses.createdAt))
            .limit(1)
      );

      const [activeRoadmap] = await measurePerformance(
        'context.postgres.active_roadmap_read',
        () =>
          db
            .select()
            .from(roadmaps)
            .where(and(eq(roadmaps.userId, userId), eq(roadmaps.status, 'ACTIVE')))
            .orderBy(desc(roadmaps.createdAt))
            .limit(1)
      );

      const activeItems = activeRoadmap
        ? await measurePerformance('context.postgres.active_roadmap_items_read', () =>
            db
              .select()
              .from(roadmapItems)
              .where(eq(roadmapItems.roadmapId, activeRoadmap.id))
              .orderBy(asc(roadmapItems.phaseNumber), asc(roadmapItems.itemOrder))
          )
        : [];

      const roadmapProgress = calculateRoadmapProgress(activeItems);

      const latestSuggestions = await measurePerformance(
        'context.postgres.company_suggestions_read',
        () =>
          db
            .select({
              id: companySuggestions.id,
              companyId: companySuggestions.companyId,
              reason: companySuggestions.reason,
              createdAt: companySuggestions.createdAt,
              company: {
                id: companies.id,
                name: companies.name,
                industry: companies.industry,
                location: companies.location,
                careerPageUrl: companies.careerPageUrl,
                roles: companies.roles,
              },
            })
            .from(companySuggestions)
            .innerJoin(companies, eq(companySuggestions.companyId, companies.id))
            .where(eq(companySuggestions.userId, userId))
            .orderBy(desc(companySuggestions.createdAt))
      );

      const userAnalyses = await measurePerformance('context.postgres.analysis_history_read', () =>
        db
          .select()
          .from(resumeAnalyses)
          .where(eq(resumeAnalyses.userId, userId))
          .orderBy(desc(resumeAnalyses.createdAt))
          .limit(15)
      );

      return {
        profile: profile ?? null,
        resumes: userResumes,
        latestResume,
        latestAnalysis: latestAnalysis ?? null,
        analysisHistory: userAnalyses.reverse(),
        latestSkillGap: latestSkillGap ?? null,
        activeRoadmap: activeRoadmap
          ? {
              ...activeRoadmap,
              items: activeItems,
              progress: roadmapProgress,
            }
          : null,
        companySuggestions: latestSuggestions,
      };
    });
  } catch (error) {
    logger.error('buildUserContext query failed', { error });
    throw new Error('Unable to load career workspace context.', { cause: error });
  }
}
