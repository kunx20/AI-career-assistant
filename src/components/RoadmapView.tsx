import React, { useMemo, useState } from 'react';
import {
  RefreshCw,
  ArrowRight,
  Check,
  Clock,
  Compass,
  Map as MapIcon,
  LayoutGrid,
  ChevronRight,
  Circle,
  Play,
} from 'lucide-react';
import type { RoadmapItemStatus } from '../lib/schemas';
import type { RoadmapItemRecord, RoadmapRecord } from '../types/career';
import {
  ROLE_ROADMAP_PRESETS,
  getCareerStage,
  getNextFocusMilestone,
} from '../lib/roadmap-presets';
import { Badge, Button, Card, PageHeader, useToast } from './ui';

interface RoadmapViewProps {
  roadmap: RoadmapRecord | null;
  onGenerateRoadmap: (targetRole?: string) => Promise<void>;
  onUpdateItemStatus: (itemId: number, status: RoadmapItemStatus) => Promise<void>;
  onOpenCareerGuide: () => void;
}

const STATUS_OPTIONS: Array<{ value: RoadmapItemStatus; label: string }> = [
  { value: 'NOT_STARTED', label: 'Not Started' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
];

type RoadmapViewMode = 'journey' | 'board';

function RadialProgressDial({ percentage }: { percentage: number }) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          strokeWidth="7"
          className="stroke-[var(--border-hairline)]"
        />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={`transition-all duration-300 motion-reduce:transition-none ${
            clamped >= 85
              ? 'stroke-[#137333] dark:stroke-[#81C995]'
              : 'stroke-[var(--text-primary)]'
          }`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          data-testid="roadmap-progress-pct"
          className="font-mono text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums"
        >
          {clamped}%
        </span>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">Complete</span>
      </div>
    </div>
  );
}

export function RoadmapView({
  roadmap,
  onGenerateRoadmap,
  onUpdateItemStatus,
  onOpenCareerGuide,
}: RoadmapViewProps) {
  const toast = useToast();
  const [viewMode, setViewMode] = useState<RoadmapViewMode>('journey');
  const [generatingRole, setGeneratingRole] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<number | null>(null);
  const [selectedPhase, setSelectedPhase] = useState<number | 'all'>('all');
  const [error, setError] = useState<string | null>(null);

  const generating = generatingRole !== null;

  const handleGenerate = async (roleOverride?: string) => {
    setError(null);
    setGeneratingRole(roleOverride ?? '__current__');
    try {
      await onGenerateRoadmap(roleOverride);
      setSelectedPhase('all');
      toast.success(
        roleOverride ? `Switched to ${roleOverride}` : 'Roadmap updated',
        'Your milestone journey is ready.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate roadmap right now.';
      setError(msg);
      toast.error('Could not load roadmap', msg);
    } finally {
      setGeneratingRole(null);
    }
  };

  const handleStatusChange = async (
    item: RoadmapItemRecord,
    nextStatus: RoadmapItemStatus
  ) => {
    setError(null);
    setUpdatingItemId(item.id);
    try {
      await onUpdateItemStatus(item.id, nextStatus);
      const label =
        nextStatus === 'COMPLETED'
          ? 'Completed'
          : nextStatus === 'IN_PROGRESS'
            ? 'In Progress'
            : 'Not Started';
      toast.success(`Marked as ${label}`, item.title);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update milestone status.';
      setError(msg);
      toast.error('Update failed', msg);
    } finally {
      setUpdatingItemId(null);
    }
  };

  const phases = useMemo(() => {
    if (!roadmap) return [];
    const map = new Map<
      number,
      { phaseNumber: number; phaseTitle: string; items: RoadmapItemRecord[] }
    >();
    for (const item of roadmap.items) {
      const existing = map.get(item.phaseNumber);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.phaseNumber, {
          phaseNumber: item.phaseNumber,
          phaseTitle: item.phaseTitle,
          items: [item],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.phaseNumber - b.phaseNumber);
  }, [roadmap]);

  const visiblePhases = useMemo(() => {
    if (selectedPhase === 'all') return phases;
    return phases.filter((p) => p.phaseNumber === selectedPhase);
  }, [phases, selectedPhase]);

  const careerStage = useMemo(
    () => getCareerStage(roadmap?.progress.percentage ?? 0),
    [roadmap?.progress.percentage]
  );

  const focusItem = useMemo(
    () => (roadmap ? getNextFocusMilestone(roadmap.items) : null),
    [roadmap]
  );

  const boardColumns = useMemo(() => {
    const items = roadmap?.items ?? [];
    return {
      NOT_STARTED: items.filter((i) => i.status === 'NOT_STARTED'),
      IN_PROGRESS: items.filter((i) => i.status === 'IN_PROGRESS'),
      COMPLETED: items.filter((i) => i.status === 'COMPLETED'),
    };
  }, [roadmap]);

  return (
    <div className="space-y-7 pb-12">
      <PageHeader
        title="Career Roadmap"
        subtitle="Follow your milestone journey, switch role tracks anytime, or manage weekly tasks on your sprint board."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={generating}
              onClick={() => handleGenerate()}
              leftIcon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`}
                  strokeWidth={1.5}
                />
              }
            >
              {generating ? 'Building...' : roadmap ? 'Regenerate Plan' : 'Generate Roadmap'}
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={onOpenCareerGuide}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              Ask AI Career Guide
            </Button>
          </div>
        }
      />

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-4 py-3 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
        >
          {error}
        </p>
      )}

      {/* Role Blueprint Explorer */}
      <section aria-label="Explore Role Roadmaps" className="space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--text-primary)]" strokeWidth={1.5} aria-hidden="true" />
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Explore Role Tracks{' '}
              <span className="font-normal text-[var(--text-muted)]">· 6 curated paths</span>
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Select any track to load a tailored milestone map
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_ROADMAP_PRESETS.map((preset) => {
            const isActiveRole =
              roadmap?.targetRole.toLowerCase() === preset.roleTitle.toLowerCase();
            const isBusy = generatingRole === preset.roleTitle;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={generating}
                aria-pressed={isActiveRole}
                onClick={() => handleGenerate(preset.roleTitle)}
                className={`group flex flex-col justify-between rounded-[20px] border p-4 text-left transition-all cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] ${
                  isActiveRole
                    ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] ring-1 ring-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span>
                      {preset.category} · {preset.timeline}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        isActiveRole
                          ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                          : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isBusy ? 'Loading...' : isActiveRole ? 'Active Track' : 'Switch →'}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-sm font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    {preset.roleTitle}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {preset.summary}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {!roadmap ? (
        <Card variant="default" radius="lg" padding="lg" className="mx-auto max-w-xl text-center">
          <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Choose a Role Track Above to Launch Your Roadmap
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Generate a personalised milestone journey tailored to your skill gap and target role.
          </p>
          <div className="mt-5 flex justify-center">
            <Button
              variant="primary"
              size="md"
              loading={generating}
              onClick={() => handleGenerate()}
            >
              {generating ? 'Building Roadmap...' : 'Generate My Roadmap'}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Top Readiness + Strategic Black Focal Next Step */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Radial Progress & Readiness Stage */}
            <Card
              as="section"
              variant="default"
              radius="lg"
              padding="md"
              className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center lg:col-span-7"
            >
              <div className="flex items-center gap-5">
                <RadialProgressDial percentage={roadmap.progress.percentage} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Active Track · Stage {careerStage.stageIndex} of 4
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                    {roadmap.targetRole}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-[var(--accent-ink)]">
                    {careerStage.stageName}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {careerStage.encouragement}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-1 sm:gap-2.5 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 shrink-0">
                <div>
                  <p className="font-mono text-lg font-semibold text-[#137333] dark:text-[#81C995] tabular-nums">
                    {roadmap.progress.completedItems}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Completed</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-[#B06000] dark:text-[#FDD663] tabular-nums">
                    {roadmap.progress.inProgressItems}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">In Progress</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                    {roadmap.progress.notStartedItems}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Up Next</p>
                </div>
              </div>
            </Card>

            {/* Strategic High-Contrast Focal Next Focus Card */}
            <Card
              as="section"
              variant="focal"
              radius="lg"
              padding="md"
              className="flex flex-col justify-between lg:col-span-5"
            >
              <div>
                <p className="text-xs font-medium text-white/60">
                  {focusItem ? 'Recommended Next Focus' : 'All Milestones Completed'}
                </p>
                {focusItem ? (
                  <>
                    <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug tracking-[-0.02em] text-white">
                      {focusItem.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                      {focusItem.description || focusItem.phaseTitle}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-white/80">
                    You finished every milestone in this track. Switch to another role track or ask
                    the AI Career Guide for your next step.
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {focusItem && (
                  <button
                    type="button"
                    disabled={updatingItemId === focusItem.id}
                    onClick={() =>
                      handleStatusChange(
                        focusItem,
                        focusItem.status === 'IN_PROGRESS' ? 'COMPLETED' : 'IN_PROGRESS'
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#FFFFFF] px-4 py-1.5 text-xs font-semibold text-[#111111] hover:bg-white/90 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {focusItem.status === 'IN_PROGRESS' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#137333]" strokeWidth={2} aria-hidden="true" />
                        <span>Complete Focus Step</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-[#111111]" strokeWidth={2} aria-hidden="true" />
                        <span>Start Focus Step</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCareerGuide}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/20 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Get Study Tips</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </Card>
          </div>

          {/* Full-Pill Phase Filter Toggles + View Mode Toggle */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={selectedPhase === 'all'}
                onClick={() => setSelectedPhase('all')}
                className={`min-h-[34px] rounded-full border px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedPhase === 'all'
                    ? 'border-[var(--cta-primary-bg)] bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Phases ({phases.length})
              </button>
              {phases.map((phase) => {
                const doneCount = phase.items.filter((i) => i.status === 'COMPLETED').length;
                const active = selectedPhase === phase.phaseNumber && viewMode === 'journey';
                return (
                  <button
                    key={phase.phaseNumber}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedPhase(phase.phaseNumber);
                      setViewMode('journey');
                    }}
                    className={`min-h-[34px] rounded-full border px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      active
                        ? 'border-[var(--cta-primary-bg)] bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Phase {phase.phaseNumber} ({doneCount}/{phase.items.length})
                  </button>
                );
              })}
            </div>

            {/* Journey Path vs Sprint Board Full-Pill Toggle */}
            <div
              role="group"
              aria-label="Roadmap view mode"
              className="inline-flex items-center gap-1 self-start rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 sm:self-auto"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'journey'}
                onClick={() => setViewMode('journey')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'journey'
                    ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Journey Path</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'board'
                    ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Sprint Board</span>
              </button>
            </div>
          </div>

          {/* VIEW 1: Visual Connected Journey Path */}
          {viewMode === 'journey' ? (
            <div className="space-y-6">
              {visiblePhases.map((phase) => {
                const phaseCompleted = phase.items.filter((i) => i.status === 'COMPLETED').length;
                const phasePct =
                  phase.items.length > 0
                    ? Math.round((phaseCompleted / phase.items.length) * 100)
                    : 0;
                const phaseDone = phasePct === 100;

                return (
                  <Card
                    as="section"
                    key={phase.phaseNumber}
                    variant="default"
                    radius="lg"
                    padding="md"
                  >
                    {/* Phase Station Header */}
                    <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold ${
                            phaseDone
                              ? 'bg-[#137333] text-white dark:bg-[#81C995] dark:text-[#090A0D]'
                              : phaseCompleted > 0
                                ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                                : 'border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          {phaseDone ? (
                            <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          ) : (
                            String(phase.phaseNumber).padStart(2, '0')
                          )}
                        </div>
                        <div>
                          <h3 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                            {phase.phaseTitle}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] tabular-nums">
                            {phaseCompleted} of {phase.items.length} milestones completed ·{' '}
                            {phasePct}% stage readiness
                          </p>
                        </div>
                      </div>

                      <div className="w-full sm:w-44">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                              phaseDone
                                ? 'bg-[#137333] dark:bg-[#81C995]'
                                : 'bg-[var(--cta-primary-bg)]'
                            }`}
                            style={{ width: `${phasePct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Connected Vertical Milestone Spine */}
                    <div className="relative mt-5 space-y-4">
                      {phase.items.map((item, idx) => {
                        const isUpdating = updatingItemId === item.id;
                        const isLast = idx === phase.items.length - 1;
                        const isCompleted = item.status === 'COMPLETED';
                        const isInProgress = item.status === 'IN_PROGRESS';

                        return (
                          <div key={item.id} className="relative flex gap-3 sm:gap-4">
                            {/* Spine Node + Vertical Rail */}
                            <div className="flex flex-col items-center pt-1">
                              <button
                                type="button"
                                disabled={isUpdating}
                                aria-label={`Quick toggle completion for ${item.title}`}
                                onClick={() =>
                                  handleStatusChange(
                                    item,
                                    isCompleted ? 'NOT_STARTED' : 'COMPLETED'
                                  )
                                }
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                                  isCompleted
                                    ? 'border-[#137333] bg-[#137333] text-white dark:border-[#81C995] dark:bg-[#81C995] dark:text-[#090A0D]'
                                    : isInProgress
                                      ? 'border-[#F9AB00]/50 bg-[#FEF7E0] text-[#B06000] dark:bg-[#F9AB00]/15 dark:text-[#FDD663]'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--text-primary)]'
                                }`}
                              >
                                {isCompleted ? (
                                  <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                                ) : isInProgress ? (
                                  <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                                ) : (
                                  <Circle className="h-2.5 w-2.5" aria-hidden="true" />
                                )}
                              </button>
                              {!isLast && (
                                <div
                                  className={`mt-1.5 w-px flex-1 min-h-6 ${
                                    isCompleted
                                      ? 'bg-[#137333]/40 dark:bg-[#81C995]/40'
                                      : 'bg-[var(--border-hairline)]'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                            </div>

                            {/* Milestone Row Content */}
                            <div
                              className={`min-w-0 flex-1 rounded-2xl border px-3.5 py-3.5 sm:px-4 transition-colors ${
                                isCompleted
                                  ? 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50'
                                  : isInProgress
                                    ? 'border-[#F9AB00]/35 bg-[#FEF7E0]/40 dark:bg-[#F9AB00]/5'
                                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                              }`}
                            >
                              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-sm font-semibold ${
                                      isCompleted
                                        ? 'text-[var(--text-muted)] line-through'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                  {item.description && (
                                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                                      {item.description}
                                    </p>
                                  )}
                                </div>

                                <div
                                  role="group"
                                  aria-label={`Status for ${item.title}`}
                                  className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-2xl sm:rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 max-w-full self-start lg:shrink-0 lg:self-center"
                                >
                                  {STATUS_OPTIONS.map((opt) => {
                                    const active = item.status === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        disabled={isUpdating}
                                        aria-pressed={active}
                                        onClick={() => handleStatusChange(item, opt.value)}
                                        className={`min-h-[32px] rounded-full px-2.5 sm:px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                          active
                                            ? opt.value === 'COMPLETED'
                                              ? 'bg-[#137333] text-white dark:bg-[#81C995] dark:text-[#090A0D]'
                                              : opt.value === 'IN_PROGRESS'
                                                ? 'bg-[#B06000] text-white dark:bg-[#FDD663] dark:text-[#090A0D]'
                                                : 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            /* VIEW 2: Interactive 3-Column Sprint Board */
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {(
                [
                  {
                    status: 'NOT_STARTED' as const,
                    title: 'Up Next',
                    subtitle: 'Queued milestones',
                    items: boardColumns.NOT_STARTED,
                    nextStatus: 'IN_PROGRESS' as const,
                    actionLabel: 'Move to In Progress',
                  },
                  {
                    status: 'IN_PROGRESS' as const,
                    title: 'In Progress',
                    subtitle: 'Currently practising',
                    items: boardColumns.IN_PROGRESS,
                    nextStatus: 'COMPLETED' as const,
                    actionLabel: 'Mark Completed',
                  },
                  {
                    status: 'COMPLETED' as const,
                    title: 'Completed',
                    subtitle: 'Ready for resume & interviews',
                    items: boardColumns.COMPLETED,
                    nextStatus: 'IN_PROGRESS' as const,
                    actionLabel: 'Move to In Progress',
                  },
                ]
              ).map((col) => (
                <Card
                  as="section"
                  key={col.status}
                  variant="default"
                  radius="lg"
                  padding="none"
                  className="flex flex-col overflow-hidden"
                >
                  <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] px-5 py-4">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {col.title}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">{col.subtitle}</p>
                    </div>
                    <Badge variant="neutral" size="sm" className="font-mono tabular-nums">
                      {col.items.length}
                    </Badge>
                  </div>

                  <div className="flex-1 divide-y divide-[var(--border-hairline)]">
                    {col.items.length === 0 ? (
                      <p className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                        No milestones in {col.title.toLowerCase()}.
                      </p>
                    ) : (
                      col.items.map((item) => (
                        <div key={item.id} className="space-y-2.5 p-5">
                          <Badge variant="accent" size="sm">
                            Phase {item.phaseNumber}
                          </Badge>
                          <p className="text-sm font-semibold leading-snug text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          {item.description && (
                            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                              {item.description}
                            </p>
                          )}
                          <div className="pt-1">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={updatingItemId === item.id}
                              onClick={() => handleStatusChange(item, col.nextStatus)}
                              rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
                            >
                              {col.actionLabel}
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
