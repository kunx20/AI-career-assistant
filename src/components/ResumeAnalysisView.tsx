import React, { useState } from 'react';
import {
  RefreshCw,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Download,
  ChevronDown,
  ChevronUp,
  FileText,
  X,
  Check,
  Plus,
  Undo2,
  Pencil,
  FileDown,
} from 'lucide-react';
import { MAX_JOB_DESCRIPTION_LENGTH, type ResumeContent } from '../lib/schemas';
import {
  addSkillsToResume,
  applyRewriteToResume,
  hasSkillInResume,
  inferSectionTarget,
  isRewriteAppliedToResume,
  toggleSkillInResume,
} from '../lib/resume-patcher';
import type {
  ResumeAnalysisHistoryItem,
  ResumeAnalysisRecord,
  ResumeRecord,
} from '../types/career';
import { AtsScoreTrendCard } from './AtsScoreTrendCard';
import { InlineResumeQuickEditor } from './InlineResumeQuickEditor';
import { Badge, Button, Card, PageHeader, useToast } from './ui';

interface ResumeAnalysisViewProps {
  resumes: ResumeRecord[];
  selectedResumeId: number | null;
  analysis: ResumeAnalysisRecord | null;
  analysisHistory: ResumeAnalysisHistoryItem[];
  defaultTargetRole: string;
  onSelectResume: (resumeId: number) => void;
  onRunAnalysis: (resumeId: number, targetRole: string, jobDescription?: string) => Promise<void>;
  onUpdateResumeContent: (resumeId: number, nextContent: ResumeContent) => Promise<ResumeRecord>;
  onDownloadResumePdf: (resume: ResumeRecord) => Promise<void>;
  onEditResume: (resume: ResumeRecord) => void;
  onDownloadReport: () => Promise<void>;
  onGoToSkillGap: () => void;
  onGoToBuilder: () => void;
}

function AtsScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
        <circle
          cx="46"
          cy="46"
          r={radius}
          fill="none"
          strokeWidth="6"
          className="stroke-[var(--border-hairline)]"
        />
        <circle
          cx="46"
          cy="46"
          r={radius}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`transition-all duration-300 motion-reduce:transition-none ${
            clamped >= 80
              ? 'stroke-[#137333] dark:stroke-[#81C995]'
              : clamped >= 60
                ? 'stroke-[var(--text-primary)]'
                : 'stroke-[#C5221F] dark:stroke-[#F28B82]'
          }`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
          {clamped}
        </span>
        <span className="text-[10px] font-medium text-[var(--text-muted)]">/ 100</span>
      </div>
    </div>
  );
}

export function ResumeAnalysisView({
  resumes,
  selectedResumeId,
  analysis,
  analysisHistory,
  defaultTargetRole,
  onSelectResume,
  onRunAnalysis,
  onUpdateResumeContent,
  onDownloadResumePdf,
  onEditResume,
  onDownloadReport,
  onGoToSkillGap,
  onGoToBuilder,
}: ResumeAnalysisViewProps) {
  const toast = useToast();
  const activeResume =
    resumes.find((r) => r.id === selectedResumeId) ?? resumes[0] ?? null;

  const [targetRole, setTargetRole] = useState(
    activeResume?.content.personal.targetRole || defaultTargetRole || ''
  );
  const [jobDescription, setJobDescription] = useState('');
  const [jdExpanded, setJdExpanded] = useState(false);
  const [running, setRunning] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [downloadingResumePdf, setDownloadingResumePdf] = useState(false);
  const [savingPatchKey, setSavingPatchKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Track edits applied directly from this ATS report
  const [appliedCount, setAppliedCount] = useState(0);
  const [lastAppliedMessage, setLastAppliedMessage] = useState<string | null>(null);
  const [appliedRewriteTargets, setAppliedRewriteTargets] = useState<Record<number, string>>({});
  const [customRewriteText, setCustomRewriteText] = useState<Record<number, string>>({});
  const [editingRewriteIdx, setEditingRewriteIdx] = useState<number | null>(null);

  // Track inline quick-editor state for weak sections & checklist suggestions
  const [openQuickEditKey, setOpenQuickEditKey] = useState<string | null>(null);
  const [completedQuickEdits, setCompletedQuickEdits] = useState<Record<string, string>>({});

  if (!activeResume) {
    return (
      <Card variant="default" radius="lg" padding="lg" className="mx-auto max-w-xl text-center">
        <h1 className="font-display text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
          No Resume to Analyse Yet
        </h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Build a resume or upload an existing PDF/DOCX first to receive immediate ATS scoring,
          weak-section diagnostics, and rewritten examples.
        </p>
        <div className="mt-6 flex justify-center">
          <Button variant="primary" size="md" onClick={onGoToBuilder}>
            Open Resume Builder
          </Button>
        </div>
      </Card>
    );
  }

  const trimmedJd = jobDescription.trim();
  const jdCharCount = jobDescription.length;
  const jdNearLimit = jdCharCount >= MAX_JOB_DESCRIPTION_LENGTH - 400;

  const triggerAnalysisRun = async () => {
    setError(null);
    setRunning(true);
    try {
      await onRunAnalysis(
        activeResume.id,
        targetRole.trim(),
        trimmedJd.length > 0 ? trimmedJd : undefined
      );
      setAppliedCount(0);
      setLastAppliedMessage(null);
      setAppliedRewriteTargets({});
      setCompletedQuickEdits({});
      setOpenQuickEditKey(null);
      setEditingRewriteIdx(null);
      toast.success('ATS report updated', 'Your latest score and recommendations are ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyse resume right now.';
      setError(msg);
      toast.error('Analysis failed', msg);
    } finally {
      setRunning(false);
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    await triggerAnalysisRun();
  };

  const commitResumePatch = async (
    patchKey: string,
    nextContent: ResumeContent,
    message: string
  ): Promise<boolean> => {
    setError(null);
    setSavingPatchKey(patchKey);
    try {
      await onUpdateResumeContent(activeResume.id, nextContent);
      setAppliedCount((prev) => prev + 1);
      setLastAppliedMessage(message);
      toast.success('Resume updated', message);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update resume right now.';
      setError(msg);
      toast.error('Update failed', msg);
      return false;
    } finally {
      setSavingPatchKey(null);
    }
  };

  const handleToggleSkillChip = async (skill: string, keyPrefix: string) => {
    const { content: nextContent, added } = toggleSkillInResume(activeResume.content, skill);
    await commitResumePatch(
      `${keyPrefix}:${skill}`,
      nextContent,
      added ? `Added "${skill}" to Resume Skills` : `Removed "${skill}" from Resume Skills`
    );
  };

  const handleAddAllSkills = async (skillsList: string[], keyPrefix: string, groupLabel: string) => {
    const { content: nextContent, addedCount } = addSkillsToResume(
      activeResume.content,
      skillsList
    );
    if (addedCount === 0) return;
    await commitResumePatch(
      `${keyPrefix}:all`,
      nextContent,
      `Added ${addedCount} ${groupLabel} to Resume Skills`
    );
  };

  const handleApplyRewrite = async (
    idx: number,
    rewrite: { section: string; before: string; after: string }
  ) => {
    const chosenAfter = (customRewriteText[idx] ?? rewrite.after).trim();
    if (!chosenAfter) return;

    const result = applyRewriteToResume(activeResume.content, {
      section: rewrite.section,
      before: rewrite.before,
      after: chosenAfter,
    });

    if (!result.changed) {
      setAppliedRewriteTargets((prev) => ({ ...prev, [idx]: result.appliedTarget }));
      setEditingRewriteIdx(null);
      return;
    }

    const ok = await commitResumePatch(
      `rewrite:${idx}`,
      result.content,
      `Applied rewrite to ${result.appliedTarget}`
    );
    if (ok) {
      setAppliedRewriteTargets((prev) => ({ ...prev, [idx]: result.appliedTarget }));
      setEditingRewriteIdx(null);
    }
  };

  const handleUndoRewrite = async (
    idx: number,
    rewrite: { section: string; before: string; after: string }
  ) => {
    const appliedAfter = (customRewriteText[idx] ?? rewrite.after).trim();
    const result = applyRewriteToResume(activeResume.content, {
      section: rewrite.section,
      before: appliedAfter,
      after: rewrite.before,
    });
    const ok = await commitResumePatch(
      `rewrite:${idx}`,
      result.content,
      `Reverted rewrite in ${result.appliedTarget}`
    );
    if (ok) {
      setAppliedRewriteTargets((prev) => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    }
  };

  const handleApplyAllRewrites = async (
    rewrites: Array<{ section: string; before: string; after: string }>
  ) => {
    let workingContent = activeResume.content;
    const nextTargets: Record<number, string> = { ...appliedRewriteTargets };
    let changesApplied = 0;

    rewrites.forEach((ex, idx) => {
      const chosenAfter = (customRewriteText[idx] ?? ex.after).trim();
      if (!chosenAfter || isRewriteAppliedToResume(workingContent, chosenAfter)) return;
      const res = applyRewriteToResume(workingContent, {
        section: ex.section,
        before: ex.before,
        after: chosenAfter,
      });
      if (res.changed) {
        workingContent = res.content;
        nextTargets[idx] = res.appliedTarget;
        changesApplied += 1;
      }
    });

    if (changesApplied === 0) return;

    const ok = await commitResumePatch(
      'rewrite:all',
      workingContent,
      `Applied ${changesApplied} rewrite${changesApplied > 1 ? 's' : ''} directly to your resume`
    );
    if (ok) {
      setAppliedRewriteTargets(nextTargets);
      setEditingRewriteIdx(null);
    }
  };

  const activeAnalysis = analysis && analysis.resumeId === activeResume.id ? analysis : null;
  const breakdown = activeAnalysis?.report.deterministicBreakdown;
  const weakSections = activeAnalysis?.report.weakSections ?? [];
  const isJdMatched = Boolean(activeAnalysis?.report.hasJobDescription);
  const jdSummary = activeAnalysis?.report.jdTitleOrSummary;

  const missingKeywordsList = activeAnalysis?.report.missingKeywords ?? [];
  const unaddedKeywordsCount = missingKeywordsList.filter(
    (kw) => !hasSkillInResume(activeResume.content, kw)
  ).length;

  const missingSkillsList = activeAnalysis?.report.missingSkills ?? [];
  const unaddedMissingSkillsCount = missingSkillsList.filter(
    (sk) => !hasSkillInResume(activeResume.content, sk)
  ).length;

  const rewritesList = activeAnalysis?.report.rewrittenExamples ?? [];
  const unappliedRewritesCount = rewritesList.filter((ex, idx) => {
    const chosenAfter = (customRewriteText[idx] ?? ex.after).trim();
    return chosenAfter.length > 0 && !isRewriteAppliedToResume(activeResume.content, chosenAfter);
  }).length;

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 transition-colors focus:border-[var(--accent-ink)] focus:outline-none';

  return (
    <div className="space-y-7 pb-12">
      <PageHeader
        title="Resume Analysis & ATS Report"
        subtitle="Combines objective structure checks (65%) with recruiter-style review (35%). Apply any rewrite, keyword, or section fix directly to your resume below."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeAnalysis && (
              <Button
                variant="outline"
                size="sm"
                loading={downloadingReport}
                onClick={async () => {
                  setError(null);
                  setDownloadingReport(true);
                  try {
                    await onDownloadReport();
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : 'Unable to download report PDF.'
                    );
                  } finally {
                    setDownloadingReport(false);
                  }
                }}
                leftIcon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                {downloadingReport ? 'Preparing...' : 'Download Report PDF'}
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={onGoToSkillGap}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              Next: Skill Gap
            </Button>
          </div>
        }
      />

      {/* Controls Card with Optional Collapsible Job Description */}
      <Card variant="default" radius="lg" padding="md">
        <form onSubmit={handleRun} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-6">
              <label
                htmlFor="analysis-resume-select"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Select Resume
              </label>
              <select
                id="analysis-resume-select"
                value={activeResume.id}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  const nextResume = resumes.find((r) => r.id === nextId);
                  if (nextResume?.content.personal.targetRole) {
                    setTargetRole(nextResume.content.personal.targetRole);
                  }
                  setAppliedCount(0);
                  setLastAppliedMessage(null);
                  setAppliedRewriteTargets({});
                  setCustomRewriteText({});
                  setEditingRewriteIdx(null);
                  setOpenQuickEditKey(null);
                  setCompletedQuickEdits({});
                  onSelectResume(nextId);
                }}
                className={inputClass}
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.source})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-6">
              <label
                htmlFor="analysis-target-role"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Target Role for ATS Check
              </label>
              <input
                id="analysis-target-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Full-Stack Software Engineer"
                className={inputClass}
              />
            </div>
          </div>

          {/* Collapsible Optional Job Description Matcher */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setJdExpanded((prev) => !prev)}
                aria-expanded={jdExpanded}
                aria-controls="analysis-jd-panel"
                className="inline-flex min-h-[32px] items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                <span>Paste Job Description (Optional)</span>
                {jdExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                )}
              </button>

              <div className="flex items-center gap-3 text-xs">
                {trimmedJd.length > 0 && (
                  <>
                    <Badge variant="success" size="sm">
                      JD matching enabled
                    </Badge>
                    <button
                      type="button"
                      onClick={() => setJobDescription('')}
                      className="inline-flex min-h-[32px] items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  </>
                )}
                <span
                  className={`font-mono tabular-nums ${
                    jdNearLimit
                      ? 'font-semibold text-[#B06000] dark:text-[#FDD663]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {jdCharCount.toLocaleString()} / {MAX_JOB_DESCRIPTION_LENGTH.toLocaleString()}
                </span>
              </div>
            </div>

            {jdExpanded && (
              <div
                id="analysis-jd-panel"
                className="border-t border-[var(--border-hairline)] px-4 py-3.5"
              >
                <label htmlFor="analysis-jd-textarea" className="sr-only">
                  Paste Job Description (Optional)
                </label>
                <textarea
                  id="analysis-jd-textarea"
                  rows={5}
                  maxLength={MAX_JOB_DESCRIPTION_LENGTH}
                  value={jobDescription}
                  onChange={(e) =>
                    setJobDescription(e.target.value.slice(0, MAX_JOB_DESCRIPTION_LENGTH))
                  }
                  placeholder="Paste a real job posting here to score exact JD keyword overlap and generate JD-tailored rewrites. Leave blank for standard role-based ATS analysis."
                  className="w-full resize-y rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 focus:border-[var(--accent-ink)] focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  Optional · Up to {MAX_JOB_DESCRIPTION_LENGTH.toLocaleString()} characters. Used
                  only to measure keyword alignment for this check.
                </p>
              </div>
            )}
          </div>

          {/* Submit Bar */}
          <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--text-muted)]">
              {trimmedJd.length > 0
                ? 'Running JD-matched ATS scoring against your pasted job description.'
                : 'Running role-based ATS scoring using structured checks + recruiter review.'}
            </p>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={running}
              leftIcon={
                <RefreshCw
                  className={`h-4 w-4 ${running ? 'animate-spin' : ''}`}
                  strokeWidth={1.5}
                />
              }
            >
              {running
                ? 'Analysing...'
                : trimmedJd.length > 0
                  ? 'Run JD-Matched Analysis'
                  : activeAnalysis
                    ? 'Re-Run Analysis'
                    : 'Run Analysis'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Live Applied Changes Sync Banner */}
      {appliedCount > 0 && (
        <div
          role="status"
          data-testid="applied-changes-banner"
          className="flex flex-col gap-3 rounded-2xl border border-[#1E8E3E]/25 bg-[#E6F4EA]/60 p-4 dark:border-[#81C995]/25 dark:bg-[#1E8E3E]/10 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-[#137333] dark:text-[#81C995]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#137333] dark:text-[#81C995]">
                {appliedCount} {appliedCount === 1 ? 'change' : 'changes'} saved directly to your
                resume
              </p>
              {lastAppliedMessage && (
                <p className="mt-0.5 truncate text-xs text-[#137333]/85 dark:text-[#81C995]/85">
                  Latest: {lastAppliedMessage}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              loading={running}
              onClick={triggerAnalysisRun}
              leftIcon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${running ? 'animate-spin' : ''}`}
                  strokeWidth={1.5}
                />
              }
            >
              Re-Run ATS Score
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={downloadingResumePdf}
              onClick={async () => {
                setError(null);
                setDownloadingResumePdf(true);
                try {
                  await onDownloadResumePdf(activeResume);
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Unable to download resume PDF.'
                  );
                } finally {
                  setDownloadingResumePdf(false);
                }
              }}
              leftIcon={<FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              {downloadingResumePdf ? 'Preparing...' : 'Resume PDF'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onEditResume(activeResume)}
              leftIcon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              Open in Builder
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-4 py-3 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
        >
          {error}
        </p>
      )}

      {!activeAnalysis ? (
        <Card variant="default" radius="lg" padding="lg" className="text-center">
          <p className="text-sm text-[var(--text-muted)]">
            Click{' '}
            <span className="font-semibold text-[var(--text-primary)]">Run Analysis</span> above to
            score <span className="font-semibold text-[var(--text-primary)]">{activeResume.title}</span>{' '}
            and inspect weak sections, missing keywords, and improved rewrites.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* ATS Score + Breakdown */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card
              variant="default"
              radius="lg"
              padding="md"
              className="flex flex-col justify-between lg:col-span-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Overall ATS Readiness
                  </p>
                  <Badge variant={isJdMatched ? 'success' : 'neutral'} size="sm">
                    {isJdMatched ? 'JD-Matched Analysis' : 'Role-Based Analysis'}
                  </Badge>
                </div>

                <div className="mt-4 flex items-center gap-5">
                  <AtsScoreRing score={activeAnalysis.atsScore} />
                  <div className="min-w-0">
                    {isJdMatched && jdSummary && (
                      <p
                        className="truncate text-xs font-semibold text-[#137333] dark:text-[#81C995]"
                        title={jdSummary}
                      >
                        Matched JD: {jdSummary}
                      </p>
                    )}
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-primary)]">
                      {activeAnalysis.atsScore >= 80
                        ? 'Strong ATS alignment — focus on targeted keywords.'
                        : activeAnalysis.atsScore >= 60
                          ? 'Solid baseline — fix the high-priority gaps below.'
                          : 'Needs stronger keywords and clearer structure before applying.'}
                    </p>
                  </div>
                </div>
              </div>

              {breakdown && (
                <p className="mt-5 border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--text-muted)] tabular-nums">
                  Structure score: {breakdown.deterministicTotal}/100 · Recruiter review:{' '}
                  {breakdown.aiRubricScore}/100
                </p>
              )}
            </Card>

            <Card variant="default" radius="lg" padding="md" className="lg:col-span-7">
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Section Score Breakdown
              </h2>
              {breakdown ? (
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {[
                    { label: 'Contact & Links', val: breakdown.contactScore, max: 15 },
                    { label: 'Summary Clarity', val: breakdown.summaryScore, max: 10 },
                    { label: 'Skills Breadth', val: breakdown.skillsScore, max: 20 },
                    { label: 'Experience & Metrics', val: breakdown.experienceMetricsScore, max: 25 },
                    { label: 'Projects & Education', val: breakdown.projectsEducationScore, max: 15 },
                    {
                      label: isJdMatched ? 'JD Keyword Overlap' : 'Keyword Overlap',
                      val: breakdown.keywordScore,
                      max: 15,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 p-3.5"
                    >
                      <p className="text-xs text-[var(--text-muted)]">{item.label}</p>
                      <p className="mt-1.5 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                        {item.val}
                        <span className="text-xs font-normal text-[var(--text-muted)]">
                          /{item.max}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Re-run analysis to view detailed section scores.
                </p>
              )}
            </Card>
          </section>

          {/* ATS Score History & Progress Trend */}
          <AtsScoreTrendCard history={analysisHistory} />

          {/* Before & After Rewrites — Direct One-Click Apply */}
          {rewritesList.length > 0 && (
            <Card as="section" variant="default" radius="lg" padding="md">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                    {isJdMatched
                      ? 'JD-Tailored Before & After Rewrites'
                      : 'Before & After Rewrite Examples'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Like a suggestion? Apply it directly to your resume in one click, or edit the
                    wording first.
                  </p>
                </div>

                {unappliedRewritesCount > 1 && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={savingPatchKey !== null}
                    loading={savingPatchKey === 'rewrite:all'}
                    onClick={() => handleApplyAllRewrites(rewritesList)}
                    leftIcon={<Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    className="self-start sm:self-auto"
                  >
                    {savingPatchKey === 'rewrite:all'
                      ? 'Applying All...'
                      : `Apply All Rewrites (${unappliedRewritesCount})`}
                  </Button>
                )}
              </div>

              <div className="mt-5 divide-y divide-[var(--border-hairline)]">
                {rewritesList.map((ex, idx) => {
                  const currentAfter = customRewriteText[idx] ?? ex.after;
                  const isApplied =
                    Boolean(appliedRewriteTargets[idx]) ||
                    isRewriteAppliedToResume(activeResume.content, currentAfter);
                  const isEditingThis = editingRewriteIdx === idx;
                  const isSavingThis = savingPatchKey === `rewrite:${idx}`;

                  return (
                    <div key={idx} className="space-y-3 py-4 first:pt-0 last:pb-0">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3.5">
                          <p className="text-xs font-medium text-[var(--text-muted)]">
                            {ex.section} · Before
                          </p>
                          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                            {ex.before}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
                          <p className="text-xs font-semibold text-[#137333] dark:text-[#81C995]">
                            Improved Version
                          </p>
                          {isEditingThis ? (
                            <div className="mt-1.5 space-y-2">
                              <label htmlFor={`rewrite-edit-${idx}`} className="sr-only">
                                Customize rewrite for {ex.section}
                              </label>
                              <textarea
                                id={`rewrite-edit-${idx}`}
                                rows={3}
                                value={currentAfter}
                                onChange={(e) =>
                                  setCustomRewriteText((prev) => ({
                                    ...prev,
                                    [idx]: e.target.value,
                                  }))
                                }
                                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
                              />
                            </div>
                          ) : (
                            <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--text-primary)]">
                              {currentAfter}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div>
                          {isApplied && (
                            <Badge variant="success" size="sm">
                              Applied to Resume
                              {appliedRewriteTargets[idx]
                                ? ` (${appliedRewriteTargets[idx]})`
                                : ''}
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isApplied ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={savingPatchKey !== null}
                              loading={isSavingThis}
                              onClick={() => handleUndoRewrite(idx, ex)}
                              aria-label={`Undo rewrite for ${ex.section}`}
                              leftIcon={<Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />}
                            >
                              {isSavingThis ? 'Reverting...' : 'Undo'}
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={savingPatchKey !== null}
                                onClick={() =>
                                  setEditingRewriteIdx(isEditingThis ? null : idx)
                                }
                                aria-label={`Edit rewrite text for ${ex.section}`}
                                leftIcon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />}
                              >
                                {isEditingThis ? 'Done Editing' : 'Edit Text'}
                              </Button>
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={savingPatchKey !== null || !currentAfter.trim()}
                                loading={isSavingThis}
                                onClick={() => handleApplyRewrite(idx, ex)}
                                aria-label={`Apply rewrite for ${ex.section}`}
                                leftIcon={<Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
                              >
                                {isSavingThis ? 'Applying...' : 'Apply to Resume'}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Weak Sections & Interactive Missing Keywords / Skills */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card variant="default" radius="lg" padding="md" className="lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Weak Sections to Fix
                </h2>
                <span className="text-xs text-[var(--text-muted)]">Edit inline</span>
              </div>

              {weakSections.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-[var(--border-hairline)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                  No weak sections detected — your resume sections look solid!
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
                  {weakSections.map((w, idx) => {
                    const key = `weak:${idx}`;
                    const isOpen = openQuickEditKey === key;
                    const savedLabel = completedQuickEdits[key];
                    return (
                      <li key={idx} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[var(--text-primary)]">
                              {w.section}
                            </span>
                            <Badge
                              variant={
                                w.priority === 'high'
                                  ? 'danger'
                                  : w.priority === 'medium'
                                    ? 'warning'
                                    : 'neutral'
                              }
                              size="sm"
                            >
                              {w.priority === 'high'
                                ? 'High priority'
                                : w.priority === 'medium'
                                  ? 'Medium priority'
                                  : 'Low priority'}
                            </Badge>
                            {savedLabel && (
                              <Badge variant="success" size="sm">
                                Updated
                              </Badge>
                            )}
                          </div>

                          <Button
                            variant={isOpen ? 'secondary' : 'outline'}
                            size="sm"
                            onClick={() => setOpenQuickEditKey(isOpen ? null : key)}
                            aria-expanded={isOpen}
                            aria-label={`Fix ${w.section} directly in resume`}
                            leftIcon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />}
                          >
                            {isOpen ? 'Close Editor' : 'Fix in Resume'}
                          </Button>
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                          {w.issue}
                        </p>
                        {w.suggestion && (
                          <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                            <span className="font-medium">Suggestion:</span> {w.suggestion}
                          </p>
                        )}

                        {isOpen && (
                          <InlineResumeQuickEditor
                            resumeContent={activeResume.content}
                            initialSection={inferSectionTarget(w.section, w.issue)}
                            contextHint={`${w.section} ${w.issue}`}
                            saving={savingPatchKey === key}
                            onCancel={() => setOpenQuickEditKey(null)}
                            onSave={async (nextContent, label) => {
                              const ok = await commitResumePatch(key, nextContent, label);
                              if (ok) {
                                setCompletedQuickEdits((prev) => ({ ...prev, [key]: label }));
                                setOpenQuickEditKey(null);
                              }
                            }}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card variant="default" radius="lg" padding="md" className="space-y-5 lg:col-span-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                    {isJdMatched ? 'Missing JD Keywords' : 'Missing Keywords'}
                  </h2>
                  {unaddedKeywordsCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={savingPatchKey !== null}
                      onClick={() =>
                        handleAddAllSkills(missingKeywordsList, 'kw', 'missing keywords')
                      }
                    >
                      + Add All ({unaddedKeywordsCount})
                    </Button>
                  )}
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Tap any skill you genuinely know to add it directly to your resume.
                </p>

                {missingKeywordsList.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {missingKeywordsList.map((kw) => {
                      const added = hasSkillInResume(activeResume.content, kw);
                      const busy = savingPatchKey === `kw:${kw}`;
                      return (
                        <button
                          key={kw}
                          type="button"
                          disabled={savingPatchKey !== null}
                          onClick={() => handleToggleSkillChip(kw, 'kw')}
                          aria-pressed={added}
                          aria-label={
                            added
                              ? `Remove ${kw} from resume skills`
                              : `Add ${kw} to resume skills`
                          }
                          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                            added
                              ? 'border-[#1E8E3E]/30 bg-[#E6F4EA] text-[#137333] dark:border-[#81C995]/30 dark:bg-[#1E8E3E]/15 dark:text-[#81C995]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          {added ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>{busy ? 'Saving...' : kw}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[var(--text-muted)]">
                    No major missing keywords detected.
                  </p>
                )}
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Missing Role Skills
                  </h3>
                  {unaddedMissingSkillsCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={savingPatchKey !== null}
                      onClick={() =>
                        handleAddAllSkills(missingSkillsList, 'ms', 'role skills')
                      }
                    >
                      + Add All ({unaddedMissingSkillsCount})
                    </Button>
                  )}
                </div>

                {missingSkillsList.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {missingSkillsList.map((skill) => {
                      const added = hasSkillInResume(activeResume.content, skill);
                      const busy = savingPatchKey === `ms:${skill}`;
                      return (
                        <button
                          key={skill}
                          type="button"
                          disabled={savingPatchKey !== null}
                          onClick={() => handleToggleSkillChip(skill, 'ms')}
                          aria-pressed={added}
                          aria-label={
                            added
                              ? `Remove ${skill} from resume skills`
                              : `Add ${skill} to resume skills`
                          }
                          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                            added
                              ? 'border-[#1E8E3E]/30 bg-[#E6F4EA] text-[#137333] dark:border-[#81C995]/30 dark:bg-[#1E8E3E]/15 dark:text-[#81C995]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          {added ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>{busy ? 'Saving...' : skill}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                    Your skills align well with this target role.
                  </p>
                )}
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Structure Notes
                </h3>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {activeAnalysis.report.structure.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#137333] dark:text-[#81C995]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </section>

          {/* Actionable Suggestions — With Direct Inline Quick Edit */}
          <Card as="section" variant="default" radius="lg" padding="md">
            <div>
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Priority Improvement Checklist
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Select Quick Edit on any suggestion to update your resume on the spot.
              </p>
            </div>

            <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
              {activeAnalysis.report.suggestions.map((item, idx) => {
                const key = `suggestion:${idx}`;
                const isOpen = openQuickEditKey === key;
                const savedLabel = completedQuickEdits[key];
                return (
                  <li key={idx} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {savedLabel ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#137333] dark:text-[#81C995]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#B06000] dark:text-[#FDD663]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <span className="text-sm leading-relaxed text-[var(--text-primary)]">
                            {item}
                          </span>
                          {savedLabel && (
                            <p className="mt-1 text-xs font-semibold text-[#137333] dark:text-[#81C995]">
                              Applied · {savedLabel}
                            </p>
                          )}
                        </div>
                      </div>

                      <Button
                        variant={isOpen ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() => setOpenQuickEditKey(isOpen ? null : key)}
                        aria-expanded={isOpen}
                        aria-label={`Quick edit resume for suggestion ${idx + 1}`}
                        leftIcon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />}
                        className="self-start shrink-0"
                      >
                        {isOpen ? 'Close Editor' : savedLabel ? 'Edit Again' : 'Quick Edit'}
                      </Button>
                    </div>

                    {isOpen && (
                      <InlineResumeQuickEditor
                        resumeContent={activeResume.content}
                        initialSection={inferSectionTarget(item)}
                        contextHint={item}
                        saving={savingPatchKey === key}
                        onCancel={() => setOpenQuickEditKey(null)}
                        onSave={async (nextContent, label) => {
                          const ok = await commitResumePatch(key, nextContent, label);
                          if (ok) {
                            setCompletedQuickEdits((prev) => ({ ...prev, [key]: label }));
                            setOpenQuickEditKey(null);
                          }
                        }}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
