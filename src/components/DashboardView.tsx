import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  FilePenLine,
  Upload,
  FileSearch,
  Target,
  Map,
  MessageSquare,
  Download,
  CheckCircle2,
  Clock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { computeCareerReadiness } from '../lib/career-math';
import { formatShortPhaseLabel } from '../lib/profile-validation';
import type { ResumeAnalysisHistoryItem, UserContextData, WorkspaceRoute } from '../types/career';
import { AtsScoreTrendCard } from './AtsScoreTrendCard';
import { Badge, Button, Card, PageHeader, useToast } from './ui';

interface DashboardViewProps {
  context: UserContextData;
  analysisHistory: ResumeAnalysisHistoryItem[];
  loading: boolean;
  onNavigate: (route: WorkspaceRoute) => void;
  onSelectResumeForAnalysis: (resumeId: number) => void;
  onDownloadReport: () => Promise<void>;
  onUpdateRoadmapItemStatus: (itemId: number, newStatus: string) => Promise<void>;
  onSelectSkillForGuide: (skill: string) => void;
}

const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Up Next',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Done',
};

export function DashboardView({
  context,
  analysisHistory,
  loading,
  onNavigate,
  onSelectResumeForAnalysis,
  onDownloadReport,
  onUpdateRoadmapItemStatus,
  onSelectSkillForGuide,
}: DashboardViewProps) {
  const toast = useToast();
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [milestoneError, setMilestoneError] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<number | null>(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  const firstName = context.profile?.fullName?.trim().split(/\s+/)[0] || 'there';
  const latestAts = context.latestAnalysis?.atsScore ?? null;
  const roadmapPct = context.activeRoadmap?.progress.percentage ?? 0;
  const completedSteps = context.activeRoadmap?.progress.completedItems ?? 0;
  const totalSteps = context.activeRoadmap?.progress.totalItems ?? 0;

  const readinessScore = computeCareerReadiness({
    atsScore: latestAts,
    roadmapPercentage: roadmapPct,
  });

  const isProfileComplete = Boolean(
    context.profile?.fullName?.trim() &&
      context.profile?.targetRole?.trim() &&
      (context.profile?.skills?.length ?? 0) > 0
  );
  const showOnboardingStrip =
    !onboardingDismissed && (context.resumes.length === 0 || !isProfileComplete);

  const onboardingSteps = [
    {
      num: '1',
      label: 'Complete Profile',
      done: isProfileComplete,
      onClick: () => onNavigate('profile'),
    },
    {
      num: '2',
      label: 'Build or Upload Resume',
      done: context.resumes.length > 0,
      onClick: () => onNavigate('resume-builder'),
    },
    {
      num: '3',
      label: 'Check ATS Score',
      done: latestAts !== null,
      onClick: () => {
        if (context.latestResume) onSelectResumeForAnalysis(context.latestResume.id);
        else onNavigate('resume-analysis');
      },
    },
    {
      num: '4',
      label: 'Start Roadmap',
      done: Boolean(context.activeRoadmap),
      onClick: () => onNavigate('roadmap'),
    },
  ];

  // Determine Strategic Next Best Action Focal Card
  const getNextBestAction = () => {
    if (!context.latestResume) {
      return {
        eyebrow: 'Recommended next step',
        title: 'Build or upload your first resume',
        desc: 'Start with a clean single-column ATS resume or upload your existing PDF or DOCX so the rest of your workspace stays in sync.',
        actionLabel: 'Build Resume',
        route: 'resume-builder' as WorkspaceRoute,
        icon: FilePenLine,
      };
    }
    if (latestAts === null || latestAts < 75) {
      return {
        eyebrow: 'Recommended next step',
        title: 'Check your ATS resume score',
        desc:
          latestAts === null
            ? 'Review how well your resume matches your target role and spot missing keywords before you start applying.'
            : `Your latest ATS score is ${latestAts}/100. Fix the highlighted sections and missing keywords to cross 75+.`,
        actionLabel: 'Check ATS Score',
        actionFn: () => {
          if (context.latestResume) {
            onSelectResumeForAnalysis(context.latestResume.id);
          } else {
            onNavigate('resume-analysis');
          }
        },
        icon: FileSearch,
      };
    }
    return {
      eyebrow: 'Recommended next step',
      title: 'Continue your career roadmap',
      desc: context.activeRoadmap
        ? `You have completed ${completedSteps} of ${totalSteps} milestones so far. Keep the momentum going with your next active step.`
        : 'Generate a practical, phase-wise learning plan based on your target role and current skills.',
      actionLabel: 'Continue Roadmap',
      route: 'roadmap' as WorkspaceRoute,
      icon: Map,
    };
  };

  const nextAction = getNextBestAction();
  const NextIcon = nextAction.icon;

  // Unified analysis history shared with ResumeAnalysisView
  const effectiveAnalysisHistory =
    analysisHistory.length > 0 ? analysisHistory : (context.analysisHistory ?? []);

  // Up Next / active items from roadmap
  const roadmapItems = context.activeRoadmap?.items ?? [];
  const activeRoadmapItems = roadmapItems.filter((i) => i.status !== 'COMPLETED').slice(0, 4);

  // Missing skills for chips
  const missingSkills = context.latestSkillGap?.missingSkills ?? [
    'System Design',
    'Testing',
    'CI/CD',
  ];

  const handleCycleStatus = async (itemId: number, title: string, currentStatus: string) => {
    const nextStatus =
      currentStatus === 'NOT_STARTED'
        ? 'IN_PROGRESS'
        : currentStatus === 'IN_PROGRESS'
          ? 'COMPLETED'
          : 'NOT_STARTED';

    setMilestoneError(null);
    setUpdatingItemId(itemId);
    try {
      await onUpdateRoadmapItemStatus(itemId, nextStatus);
      const nextLabel = STATUS_LABELS[nextStatus] ?? nextStatus;
      toast.success(`Marked as ${nextLabel}`, title);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update milestone status right now.';
      setMilestoneError(msg);
      toast.error('Could not update milestone', msg);
    } finally {
      setUpdatingItemId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-36 animate-pulse rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-12">
      {/* Header with Clean Mobile Action Grid */}
      <PageHeader
        title={`Welcome back, ${firstName}`}
        subtitle={
          context.profile?.targetRole
            ? `Target role: ${context.profile.targetRole}`
            : 'Target role not set yet — add your role in Profile or Skill Gap.'
        }
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="primary"
              size="sm"
              className="col-span-2 w-full sm:col-span-1 sm:w-auto"
              onClick={() => onNavigate('resume-builder')}
              leftIcon={<FilePenLine className="h-4 w-4" strokeWidth={1.5} />}
            >
              Build Resume
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => onNavigate('resume-upload')}
              leftIcon={<Upload className="h-4 w-4" strokeWidth={1.5} />}
            >
              Upload PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              loading={downloadingReport}
              onClick={async () => {
                setDownloadingReport(true);
                try {
                  await onDownloadReport();
                  toast.success('Career report ready', 'Your PDF download has started.');
                } catch {
                  toast.error('Download failed', 'Please try downloading the report again.');
                } finally {
                  setDownloadingReport(false);
                }
              }}
              leftIcon={<Download className="h-4 w-4" strokeWidth={1.5} />}
            >
              {downloadingReport ? 'Preparing...' : 'Report PDF'}
            </Button>
          </div>
        }
      />

      {/* Dismissible New-User Getting Started Strip */}
      {showOnboardingStrip && (
        <Card
          as="section"
          aria-label="Getting started checklist"
          variant="subtle"
          radius="lg"
          padding="sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Getting Started Checklist
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Complete these four steps to unlock tailored recommendations across your workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOnboardingDismissed(true)}
              aria-label="Dismiss getting started checklist"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onboardingSteps.map((step, idx) => (
              <React.Fragment key={step.num}>
                <button
                  type="button"
                  onClick={step.onClick}
                  className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] ${
                    step.done
                      ? 'border-transparent bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/15 dark:text-[#81C995]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {step.done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                      {step.num}.
                    </span>
                  )}
                  <span>{step.label}</span>
                </button>
                {idx < onboardingSteps.length - 1 && (
                  <span
                    className="hidden sm:inline text-xs text-[var(--text-muted)]"
                    aria-hidden="true"
                  >
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </Card>
      )}

      {/* High-Contrast Strategic Focal Card (Antigravity Obsidian Block) */}
      <Card
        as="section"
        aria-label="Next best action"
        variant="focal"
        radius="lg"
        padding="lg"
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white">
              <NextIcon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white/65">{nextAction.eyebrow}</p>
              <h2 className="mt-1.5 font-display text-xl font-bold tracking-[-0.03em] text-white sm:text-2xl">
                {nextAction.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/75">
                {nextAction.desc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (nextAction.actionFn) {
                nextAction.actionFn();
              } else if (nextAction.route) {
                onNavigate(nextAction.route);
              }
            }}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-medium text-[#090A0D] hover:bg-[#E5E7EB] transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span>{nextAction.actionLabel}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </Card>

      {/* 4 Semantic Keyboard-Accessible KPI Cards */}
      <section
        aria-label="Career summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <button
          type="button"
          onClick={() => onNavigate('roadmap')}
          className="group w-full rounded-[24px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
        >
          <Card
            variant="default"
            radius="lg"
            padding="md"
            className="h-full transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:border-[var(--border-strong)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Career Readiness
              </span>
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <path
                    stroke="var(--border-hairline)"
                    strokeWidth="3.2"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="stroke-[var(--accent-ink)] transition-all duration-500"
                    strokeDasharray={`${readinessScore}, 100`}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <span className="absolute font-mono text-[9px] font-semibold text-[var(--text-primary)] tabular-nums">
                  {readinessScore}%
                </span>
              </div>
            </div>
            <p className="mt-2 font-mono text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
              {readinessScore}%
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              Combined ATS &amp; roadmap progress
            </p>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('resume-builder')}
          className="group w-full rounded-[24px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
        >
          <Card
            variant="default"
            radius="lg"
            padding="md"
            className="h-full transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:border-[var(--border-strong)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">Saved Resumes</span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <p className="mt-4 font-mono text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
              {context.resumes.length}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] truncate">
              {context.latestResume ? `Latest: ${context.latestResume.title}` : 'Build or upload'}
            </p>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => {
            if (context.latestResume) onSelectResumeForAnalysis(context.latestResume.id);
            else onNavigate('resume-builder');
          }}
          className="group w-full rounded-[24px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
        >
          <Card
            variant="default"
            radius="lg"
            padding="md"
            className="h-full transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:border-[var(--border-strong)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">Latest ATS Score</span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <p className="mt-4 font-mono text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
              {latestAts !== null ? `${latestAts}/100` : '—'}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] truncate">
              {latestAts !== null
                ? `${context.latestAnalysis?.report.missingKeywords.length ?? 0} missing keywords`
                : 'Run your first check'}
            </p>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('companies')}
          className="group w-full rounded-[24px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
        >
          <Card
            variant="default"
            radius="lg"
            padding="md"
            className="h-full transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:border-[var(--border-strong)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Matched Companies
              </span>
              <ArrowUpRight
                className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <p className="mt-4 font-mono text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
              {context.companySuggestions.length}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              Verified hiring directory
            </p>
          </Card>
        </button>
      </section>

      {/* Unified ATS Score Trend Chart & Up Next Milestones Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <AtsScoreTrendCard
          history={effectiveAnalysisHistory}
          showEmptyState
          title="ATS Score Progression Trend"
          subtitle="Track how your resume score improves after each edit."
          className="lg:col-span-7"
          onRunAnalysis={() => {
            if (context.latestResume) onSelectResumeForAnalysis(context.latestResume.id);
            else onNavigate('resume-builder');
          }}
        />

        {/* Right: Clean Up Next Milestones Widget */}
        <Card
          as="section"
          aria-label="Up next milestones"
          variant="default"
          radius="lg"
          padding="md"
          className="lg:col-span-5 flex flex-col"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Up Next Milestones
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="text-xs font-semibold text-[var(--accent-ink)] hover:underline whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] rounded"
            >
              View Full Roadmap →
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Tap any status pill to update your roadmap progress immediately.
          </p>

          {milestoneError && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 p-3 text-xs text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
            >
              {milestoneError}
            </p>
          )}

          {activeRoadmapItems.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/60 p-6 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No active roadmap yet
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Compare your skills with your target role to build a step-by-step plan.
              </p>
              <div className="mt-4">
                <Button variant="primary" size="sm" onClick={() => onNavigate('skill-gap')}>
                  Generate Roadmap
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[var(--border-hairline)]">
              {activeRoadmapItems.map((item) => {
                const isCompleted = item.status === 'COMPLETED';
                const isInProgress = item.status === 'IN_PROGRESS';
                const isUpdating = updatingItemId === item.id;
                const shortPhase = formatShortPhaseLabel(item.phaseTitle, item.phaseNumber);

                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <Badge variant="accent" size="sm">
                        {shortPhase}
                      </Badge>
                      <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-snug text-[var(--text-primary)]">
                        {item.title}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleCycleStatus(item.id, item.title, item.status)}
                      aria-label={`Change status for ${item.title}`}
                      className={`mt-1 inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] disabled:opacity-50 ${
                        isCompleted
                          ? 'border-transparent bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/15 dark:text-[#81C995]'
                          : isInProgress
                            ? 'border-transparent bg-[#FEF7E0] text-[#B06000] dark:bg-[#FBBC05]/15 dark:text-[#FDD663]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {isCompleted ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>Done</span>
                        </>
                      ) : isInProgress ? (
                        <>
                          <Clock className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>In Progress</span>
                        </>
                      ) : (
                        <span>Up Next</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Career Pipeline & Priority Skill Gaps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          as="section"
          aria-label="Connected career steps"
          variant="default"
          radius="lg"
          padding="md"
          className="lg:col-span-7"
        >
          <h2 className="font-display text-lg font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Your Connected Career Steps
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Every tool reads directly from your shared career profile so nothing falls out of sync.
          </p>

          <div className="mt-5 divide-y divide-[var(--border-hairline)]">
            <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <FileSearch
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-primary)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Resume Analysis
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {context.latestResume
                      ? `Review ATS breakdown and rewrites for "${context.latestResume.title}".`
                      : 'Create or upload a resume first to get an instant ATS score.'}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (context.latestResume) onSelectResumeForAnalysis(context.latestResume.id);
                  else onNavigate('resume-builder');
                }}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                {context.latestResume ? 'Open Analysis' : 'Create Resume'}
              </Button>
            </div>

            <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <Target
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-primary)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Skill Gap Analysis
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {context.latestSkillGap
                      ? `${context.latestSkillGap.missingSkills.length} missing skills identified for ${context.latestSkillGap.targetRole}.`
                      : 'Pick a target role to see what you already have and what to learn next.'}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('skill-gap')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Review Gaps
              </Button>
            </div>

            <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <Map
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-primary)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Personalised Roadmap
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {context.activeRoadmap
                      ? `${context.activeRoadmap.targetRole} · ${roadmapPct}% completed`
                      : 'Build a step-by-step learning plan with live progress tracking.'}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('roadmap')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Open Roadmap
              </Button>
            </div>

            <div className="flex flex-col gap-3 py-4 pb-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <MessageSquare
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-primary)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    AI Career Guide
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Ask practical questions tailored to your resume, missing skills, and roadmap.
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('career-guide')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Open Guide
              </Button>
            </div>
          </div>
        </Card>

        {/* Right: Top Priority Skill Gaps */}
        <Card
          as="section"
          aria-label="Top priority skill gaps"
          variant="default"
          radius="lg"
          padding="md"
          className="lg:col-span-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                Top Priority Skill Gaps
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('skill-gap')}
                className="text-xs font-semibold text-[var(--accent-ink)] hover:underline whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] rounded"
              >
                View All →
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Choose any skill below to get a focused 7-day learning plan from your AI Career Guide.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {missingSkills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => onSelectSkillForGuide(skill)}
                  className="group inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
                >
                  <span>{skill}</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-ink)] transition-colors"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-[#137333] dark:text-[#81C995]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Verified Progress Tracking
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  Your ATS scores, readiness metrics, and roadmap completion update automatically as
                  you improve your profile and resume.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
