import type { ResumeAnalysisHistoryItem } from './schemas.ts';
import type { ResumeAnalysisRecord } from '../types/career.ts';

type ContextAnalysisHistoryItem = ResumeAnalysisRecord | ResumeAnalysisHistoryItem;

export function normalizeContextAnalysisHistory(
  history: ContextAnalysisHistoryItem[] | undefined,
  resumeId: number | null
): ResumeAnalysisHistoryItem[] {
  if (!history || resumeId === null) return [];

  return history
    .filter((item) => !('resumeId' in item) || item.resumeId === resumeId)
    .map((item) => ({
      id: item.id,
      atsScore: item.atsScore,
      createdAt: item.createdAt,
      hasJobDescription:
        'hasJobDescription' in item
          ? item.hasJobDescription
          : Boolean(item.report.hasJobDescription),
      modelName: item.modelName,
    }))
    .sort(
      (a, b) =>
        Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id
    );
}

export function shouldLoadCareerGuideHistory(input: {
  pathname: string;
  isAuthenticated: boolean;
  workspaceReady: boolean;
  isPreviewMode: boolean;
}): boolean {
  const pathname = input.pathname.replace(/\/+$/, '') || '/';
  return (
    pathname === '/career-guide' &&
    input.isAuthenticated &&
    input.workspaceReady &&
    !input.isPreviewMode
  );
}
