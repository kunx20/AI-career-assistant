import React, { useState } from 'react';
import { Target, ArrowRight, CheckCircle2, AlertCircle, TrendingUp } from 'lucide-react';
import { POPULAR_ROLES } from '../lib/demo-data';
import type { SkillGapRecord } from '../types/career';
import { Badge, Button, Card, PageHeader, useToast } from './ui';

interface SkillGapViewProps {
  skillGap: SkillGapRecord | null;
  defaultTargetRole: string;
  onRunSkillGap: (targetRole: string) => Promise<void>;
  onGenerateRoadmap: () => Promise<void>;
}

export function SkillGapView({
  skillGap,
  defaultTargetRole,
  onRunSkillGap,
  onGenerateRoadmap,
}: SkillGapViewProps) {
  const toast = useToast();
  const [targetRole, setTargetRole] = useState(
    skillGap?.targetRole || defaultTargetRole || 'Full-Stack Software Engineer'
  );
  const [running, setRunning] = useState(false);
  const [generatingMap, setGeneratingMap] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRole.trim()) {
      setError('Please enter or select a target role first.');
      return;
    }
    setError(null);
    setRunning(true);
    try {
      await onRunSkillGap(targetRole.trim());
      toast.success('Skill gap report updated', `Compared your profile against ${targetRole.trim()}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run skill gap analysis right now.';
      setError(msg);
      toast.error('Analysis failed', msg);
    } finally {
      setRunning(false);
    }
  };

  const handleBuildRoadmap = async () => {
    setError(null);
    setGeneratingMap(true);
    try {
      await onGenerateRoadmap();
      toast.success('Career roadmap generated', 'Your milestone plan is ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate roadmap right now.';
      setError(msg);
      toast.error('Could not generate roadmap', msg);
    } finally {
      setGeneratingMap(false);
    }
  };

  return (
    <div className="space-y-7 pb-12">
      <PageHeader
        title="Target Role & Skill Gap"
        subtitle="Pick a common tech or business role — or type any custom role — to compare your profile and latest resume against hiring expectations."
        actions={
          skillGap ? (
            <Button
              variant="primary"
              size="md"
              loading={generatingMap}
              onClick={handleBuildRoadmap}
              rightIcon={<ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
            >
              {generatingMap ? 'Building Roadmap...' : 'Generate Roadmap'}
            </Button>
          ) : undefined
        }
      />

      {/* Role Input Form */}
      <Card variant="default" radius="lg" padding="md">
        <form onSubmit={handleAnalyze} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            <div className="md:col-span-8">
              <label
                htmlFor="skillgap-role"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Target Role
              </label>
              <input
                id="skillgap-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Full-Stack Software Engineer, Product Manager, Data Analyst"
                className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 transition-colors focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>
            <div className="md:col-span-4">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={running}
                leftIcon={<Target className="h-4 w-4" strokeWidth={1.5} />}
                className="w-full"
              >
                {running ? 'Comparing Skills...' : 'Analyse Skill Gap'}
              </Button>
            </div>
          </div>

          {/* Full-Pill Role Quick-Select Toggles */}
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Quick-select popular roles
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {POPULAR_ROLES.map((role) => {
                const isSelected = targetRole.trim().toLowerCase() === role.toLowerCase();
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setTargetRole(role)}
                    className={`min-h-[32px] rounded-full border px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] ${
                      isSelected
                        ? 'border-[var(--cta-primary-bg)] bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-3.5 py-2.5 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
            >
              {error}
            </p>
          )}
        </form>
      </Card>

      {/* Results */}
      {skillGap ? (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                Gap Report{' '}
                <span className="text-[var(--text-muted)]">for {skillGap.targetRole}</span>
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="success" size="sm" className="font-mono tabular-nums">
                  {skillGap.existingSkills.length} existing
                </Badge>
                <Badge variant="danger" size="sm" className="font-mono tabular-nums">
                  {skillGap.missingSkills.length} missing
                </Badge>
                <Badge variant="accent" size="sm" className="font-mono tabular-nums">
                  {skillGap.recommendedSkills.length} recommended
                </Badge>
              </div>
            </div>
            <Button
              variant="secondary"
              size="md"
              loading={generatingMap}
              onClick={handleBuildRoadmap}
              rightIcon={<ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
              className="self-start sm:self-auto"
            >
              {generatingMap ? 'Building Roadmap...' : 'Build Roadmap from Gaps'}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card as="section" variant="default" radius="lg" padding="md">
              <div className="flex items-center gap-2 text-[#137333] dark:text-[#81C995]">
                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Existing Skills
                </h3>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Verified from your profile and latest resume
              </p>
              <ul className="mt-4 divide-y divide-[var(--border-hairline)] text-sm text-[var(--text-primary)]">
                {skillGap.existingSkills.map((skill) => (
                  <li key={skill} className="py-2.5 first:pt-0 last:pb-0">
                    {skill}
                  </li>
                ))}
              </ul>
            </Card>

            <Card as="section" variant="default" radius="lg" padding="md">
              <div className="flex items-center gap-2 text-[#C5221F] dark:text-[#F28B82]">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Missing Core Skills
                </h3>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Priority gaps to close in your learning roadmap
              </p>
              <ul className="mt-4 divide-y divide-[var(--border-hairline)] text-sm text-[var(--text-primary)]">
                {skillGap.missingSkills.map((skill) => (
                  <li key={skill} className="py-2.5 first:pt-0 last:pb-0 font-medium">
                    {skill}
                  </li>
                ))}
              </ul>
            </Card>

            <Card as="section" variant="default" radius="lg" padding="md">
              <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                <TrendingUp className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Recommended Skills
                </h3>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Complementary tools that strengthen applications
              </p>
              <ul className="mt-4 divide-y divide-[var(--border-hairline)] text-sm text-[var(--text-primary)]">
                {skillGap.recommendedSkills.map((skill) => (
                  <li key={skill} className="py-2.5 first:pt-0 last:pb-0">
                    {skill}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      ) : (
        <Card variant="default" radius="lg" padding="lg" className="text-center">
          <p className="text-sm text-[var(--text-muted)]">
            Choose a target role above and click{' '}
            <span className="font-semibold text-[var(--text-primary)]">Analyse Skill Gap</span> to
            map your strengths and missing competencies.
          </p>
        </Card>
      )}
    </div>
  );
}
