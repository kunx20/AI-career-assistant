import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  RefreshCw,
  Search,
  Plus,
  Trash2,
  MapPin,
  Briefcase,
  CheckCircle2,
  X,
} from 'lucide-react';
import { toSafeHttpUrl, evaluateCompanyMatch } from '../lib/career-math';
import { filterCompanyDirectory } from '../lib/company-directory';
import type { CompanyRecord, CompanySuggestionRecord } from '../types/career';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  PageHeader,
  useToast,
  type BadgeVariant,
} from './ui';

function getMatchBadgeVariant(score: number): BadgeVariant {
  if (score >= 80) return 'success';
  if (score >= 65) return 'accent';
  if (score >= 50) return 'warning';
  return 'neutral';
}

const INPUT_CLASS =
  'mt-1.5 w-full min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] transition-colors focus:border-[var(--text-primary)] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ring-focus)]';

interface CompanySuggestionsViewProps {
  suggestions: CompanySuggestionRecord[];
  targetRole: string;
  candidateSkills: string[];
  onGenerateSuggestions: () => Promise<void>;
  onOpenDirectory: () => void;
}

export function CompanySuggestionsView({
  suggestions,
  targetRole,
  candidateSkills,
  onGenerateSuggestions,
  onOpenDirectory,
}: CompanySuggestionsViewProps) {
  const toast = useToast();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rankedSuggestions = useMemo(() => {
    return suggestions
      .map((item) => ({
        item,
        evaluation: evaluateCompanyMatch(candidateSkills, item.company, targetRole),
      }))
      .sort((a, b) => {
        if (b.evaluation.score !== a.evaluation.score) {
          return b.evaluation.score - a.evaluation.score;
        }
        return a.item.company.name.localeCompare(b.item.company.name);
      });
  }, [suggestions, candidateSkills, targetRole]);

  const handleGenerate = async () => {
    setError(null);
    setGenerating(true);
    try {
      await onGenerateSuggestions();
      toast.success(
        'Company matches refreshed',
        `Ranked organisations for ${targetRole || 'your target role'} using your latest skills.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to generate company suggestions right now.';
      setError(msg);
      toast.error('Unable to refresh matches', msg);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Role-Aligned Matches"
        title="Company Suggestions"
        subtitle={`Matched against our verified hiring directory for ${targetRole || 'your target role'}. Ranked by role alignment and skill overlap — with verified careers links only.`}
        actions={
          <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
            <Button
              variant="primary"
              size="md"
              loading={generating}
              onClick={handleGenerate}
              leftIcon={
                !generating ? (
                  <RefreshCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                ) : undefined
              }
            >
              {generating ? 'Matching Companies...' : 'Refresh Suggestions'}
            </Button>

            <Button variant="secondary" size="md" onClick={onOpenDirectory}>
              Browse Full Directory
            </Button>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#C5221F]/25 bg-[#FCE8E6] px-4 py-3 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/15 dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      {rankedSuggestions.length === 0 ? (
        <Card variant="default" radius="lg" padding="lg" className="mx-auto max-w-xl text-center">
          <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            No Company Suggestions Yet
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Generate role-matched suggestions from our verified hiring directory based on your
            resume skills and roadmap progress.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="primary" size="md" loading={generating} onClick={handleGenerate}>
              {generating ? 'Matching...' : 'Generate Company Matches'}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {rankedSuggestions.map(({ item, evaluation }) => {
            const safeUrl = toSafeHttpUrl(item.company.careerPageUrl);
            const matchedSkills = evaluation.matchedSkills.slice(0, 4);
            const displayRoles =
              evaluation.matchedRoles.length > 0
                ? evaluation.matchedRoles.slice(0, 3)
                : item.company.roles.slice(0, 3);

            return (
              <Card
                key={item.id}
                as="article"
                variant="default"
                radius="lg"
                padding="md"
                className="flex flex-col justify-between transition-colors duration-150 hover:border-[var(--border-strong)]"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                        {item.company.name}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                          <span>{item.company.industry}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                          <span>{item.company.location}</span>
                        </span>
                      </div>
                    </div>

                    <Badge variant={getMatchBadgeVariant(evaluation.score)} size="md">
                      {evaluation.score}% Match
                    </Badge>
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--text-muted)]">{item.reason}</p>

                  {matchedSkills.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-subtle)]">
                        Matched Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {matchedSkills.map((skill) => (
                          <Badge
                            key={skill}
                            variant="neutral"
                            size="sm"
                            icon={
                              <CheckCircle2
                                className="h-3 w-3 text-[#137333] dark:text-[#81C995]"
                                strokeWidth={1.75}
                              />
                            }
                          >
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                  <span className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {displayRoles.join(' · ')}
                  </span>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] whitespace-nowrap"
                    >
                      <span>Visit Careers</span>
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CompanyDirectoryViewProps {
  companies: CompanyRecord[];
  loading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  candidateSkills: string[];
  targetRole: string;
  onAddCustomCompany: (input: {
    name: string;
    industry: string;
    location: string;
    careerPageUrl: string;
    roles: string[];
  }) => Promise<void>;
  onDeleteCustomCompany: (id: number) => Promise<void>;
}

export function CompanyDirectoryView({
  companies,
  loading,
  loadError,
  onRetryLoad,
  candidateSkills,
  targetRole,
  onAddCustomCompany,
  onDeleteCustomCompany,
}: CompanyDirectoryViewProps) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [industry, setIndustry] = useState('all');
  const [locationFilter, setLocationFilter] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [companyToDelete, setCompanyToDelete] = useState<CompanyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formName, setFormName] = useState('');
  const [formIndustry, setFormIndustry] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formRoles, setFormRoles] = useState('');

  const industries = useMemo(
    () => Array.from(new Set(companies.map((c) => c.industry))).sort(),
    [companies]
  );

  const hasActiveFilters =
    query.trim().length > 0 || industry !== 'all' || locationFilter.trim().length > 0;

  const filteredWithMatches = useMemo(() => {
    return filterCompanyDirectory(companies, { query, industry, location: locationFilter })
      .map((company) => ({
        company,
        evaluation: evaluateCompanyMatch(candidateSkills, company, targetRole),
      }));
  }, [companies, query, industry, locationFilter, candidateSkills, targetRole]);

  const handleCloseAddModal = () => {
    if (submitting) return;
    setShowAddModal(false);
    setError(null);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const rolesArr = formRoles
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);

    if (
      !formName.trim() ||
      !formIndustry.trim() ||
      !formLocation.trim() ||
      !formUrl.trim() ||
      rolesArr.length === 0
    ) {
      setError('Please fill in all required fields and add at least one target role.');
      return;
    }

    const safeUrl = toSafeHttpUrl(formUrl.trim());
    if (!safeUrl) {
      setError('Please enter a valid web address for the careers page (for example, https://stripe.com/jobs).');
      return;
    }

    const companyName = formName.trim();
    setSubmitting(true);
    try {
      await onAddCustomCompany({
        name: companyName,
        industry: formIndustry.trim(),
        location: formLocation.trim(),
        careerPageUrl: safeUrl,
        roles: rolesArr,
      });
      setShowAddModal(false);
      setFormName('');
      setFormIndustry('');
      setFormLocation('');
      setFormUrl('');
      setFormRoles('');
      toast.success(
        `${companyName} added to directory`,
        'Your role match score has been calculated automatically.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to add custom company right now.';
      setError(msg);
      toast.error('Could not add company', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!companyToDelete) return;
    const target = companyToDelete;
    setDeleting(true);
    try {
      await onDeleteCustomCompany(target.id);
      setCompanyToDelete(null);
      toast.info(`${target.name} removed`, 'Removed from your target company directory.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to remove custom company.';
      toast.error('Could not remove company', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Verified Hiring Directory"
        title="Company Directory"
        subtitle="Explore verified hiring organisations and track your own custom target companies with live role match scores."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setError(null);
              setShowAddModal(true);
            }}
            leftIcon={<Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
          >
            Add Target Company
          </Button>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C5221F]/25 bg-[#FCE8E6] px-4 py-3 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/15 dark:text-[#F28B82]"
        >
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" onClick={onRetryLoad}>
            Retry
          </Button>
        </div>
      )}

      {/* Filter Controls */}
      <Card variant="default" radius="lg" padding="md">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="dir-search"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Search Company or Role
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-subtle)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                id="dir-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Razorpay, Full-Stack, Frontend"
                className="w-full min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-10 pr-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] transition-colors focus:border-[var(--text-primary)] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ring-focus)]"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="dir-industry"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Industry
            </label>
            <select
              id="dir-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="all">All Industries</option>
              {industries.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="dir-location"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Location
            </label>
            <input
              id="dir-location"
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="e.g. Bengaluru, Remote"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5">
            <p className="text-xs text-[var(--text-muted)]">
              Filtering {filteredWithMatches.length} matching{' '}
              {filteredWithMatches.length === 1 ? 'company' : 'companies'}.
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery('');
                setIndustry('all');
                setLocationFilter('');
              }}
              leftIcon={<X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              Clear Filters
            </Button>
          </div>
        )}
      </Card>

      {/* Directory Listing: Hairline Table (md+) & Card List (mobile) */}
      <Card variant="default" radius="lg" padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4 sm:px-6">
          <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Verified Companies &amp; Target List
          </h2>
          <span
            data-testid="company-directory-count"
            className="font-mono text-xs text-[var(--text-muted)] tabular-nums"
          >
            Showing {filteredWithMatches.length} of {companies.length}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl bg-[var(--bg-subtle)]"
              />
            ))}
          </div>
        ) : loadError && companies.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-[var(--text-muted)]">
              Company data could not be loaded. Retry to view the directory.
            </p>
          </div>
        ) : filteredWithMatches.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-[var(--text-muted)]">
              No companies match your current filters. Try clearing a filter or add a custom target company.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Responsive Card List (< 768px) — zero horizontal clipping */}
            <div className="space-y-3 p-4 md:hidden" data-testid="company-directory-mobile-list">
              {filteredWithMatches.map(({ company: c, evaluation }) => {
                const safeUrl = toSafeHttpUrl(c.careerPageUrl);
                const isCustom = Boolean(c.userId);
                return (
                  <article
                    key={c.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                            {c.name}
                          </h3>
                          {isCustom && (
                            <Badge variant="accent" size="sm">
                              Custom
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{c.industry}</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--text-subtle)]">
                          <MapPin className="h-3 w-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                          <span>{c.location}</span>
                        </p>
                      </div>
                      <Badge variant={getMatchBadgeVariant(evaluation.score)} size="sm">
                        {evaluation.score}% Match
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {c.roles.map((role) => (
                        <span
                          key={role}
                          className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]"
                        >
                          {role}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 border-t border-[var(--border-hairline)] pt-3">
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
                        >
                          <span>Visit Careers</span>
                          <ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </a>
                      )}
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => setCompanyToDelete(c)}
                          aria-label={`Delete ${c.name}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#C5221F]/25 bg-[#FCE8E6]/60 text-[#C5221F] transition-colors hover:bg-[#FCE8E6] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/15 dark:text-[#F28B82] dark:hover:bg-[#EA4335]/25 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Tablet & Desktop Hairline Table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-xs font-medium text-[var(--text-muted)]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">
                      Company
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Industry
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Location
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Role Match
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Common Roles
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {filteredWithMatches.map(({ company: c, evaluation }) => {
                    const safeUrl = toSafeHttpUrl(c.careerPageUrl);
                    const isCustom = Boolean(c.userId);
                    return (
                      <tr
                        key={c.id}
                        className="transition-colors duration-150 hover:bg-[var(--bg-subtle)]/60"
                      >
                        <td className="px-5 py-3.5 font-medium text-[var(--text-primary)] whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span>{c.name}</span>
                            {isCustom && (
                              <Badge variant="accent" size="sm">
                                Custom
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="max-w-[165px] truncate px-4 py-3.5 text-[var(--text-muted)]">
                          {c.industry}
                        </td>
                        <td className="max-w-[175px] truncate px-4 py-3.5 text-[var(--text-muted)]">
                          {c.location}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <Badge variant={getMatchBadgeVariant(evaluation.score)} size="sm">
                            {evaluation.score}% Match
                          </Badge>
                        </td>
                        <td className="max-w-[190px] xl:max-w-[230px] truncate px-4 py-3.5 text-xs text-[var(--text-muted)]">
                          {c.roles.join(' · ')}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
                              >
                                <span>Visit Careers</span>
                                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              </a>
                            )}
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => setCompanyToDelete(c)}
                                aria-label={`Delete ${c.name}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent text-[#C5221F] transition-colors hover:border-[#C5221F]/25 hover:bg-[#FCE8E6] dark:text-[#F28B82] dark:hover:border-[#F28B82]/25 dark:hover:bg-[#EA4335]/15 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
                              >
                                <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Accessible Add Custom Target Company Dialog */}
      <Dialog
        open={showAddModal}
        onClose={handleCloseAddModal}
        title="Add Custom Target Company"
        description="Track your own target companies and check role match percentages instantly."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={handleCloseAddModal}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-custom-company-form"
              variant="primary"
              size="md"
              loading={submitting}
            >
              {submitting ? 'Saving...' : 'Save Company'}
            </Button>
          </>
        }
      >
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-[#C5221F]/25 bg-[#FCE8E6] px-3.5 py-2.5 text-xs text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/15 dark:text-[#F28B82]"
          >
            {error}
          </p>
        )}

        <form id="add-custom-company-form" onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="company-name-input"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Company Name
              <span className="text-[#C5221F] dark:text-[#F28B82]" aria-hidden="true">
                {' '}
                *
              </span>
            </label>
            <input
              id="company-name-input"
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Linear, Zepto, Meesho"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="company-industry-input"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Industry
                <span className="text-[#C5221F] dark:text-[#F28B82]" aria-hidden="true">
                  {' '}
                  *
                </span>
              </label>
              <input
                id="company-industry-input"
                type="text"
                required
                value={formIndustry}
                onChange={(e) => setFormIndustry(e.target.value)}
                placeholder="e.g. Developer Tools, FinTech"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="company-location-input"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Location
                <span className="text-[#C5221F] dark:text-[#F28B82]" aria-hidden="true">
                  {' '}
                  *
                </span>
              </label>
              <input
                id="company-location-input"
                type="text"
                required
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                placeholder="e.g. Bengaluru, India / Remote"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="company-url-input"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Career Page URL
              <span className="text-[#C5221F] dark:text-[#F28B82]" aria-hidden="true">
                {' '}
                *
              </span>
            </label>
            <input
              id="company-url-input"
              type="text"
              required
              value={formUrl}
              onChange={(e) => setFormUrl(e.target.value)}
              placeholder="https://linear.app/careers"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="company-roles-input"
              className="block text-xs font-medium text-[var(--text-primary)]"
            >
              Target Roles (comma separated)
              <span className="text-[#C5221F] dark:text-[#F28B82]" aria-hidden="true">
                {' '}
                *
              </span>
            </label>
            <input
              id="company-roles-input"
              type="text"
              required
              value={formRoles}
              onChange={(e) => setFormRoles(e.target.value)}
              placeholder="Full-Stack Engineer, Frontend Engineer"
              className={INPUT_CLASS}
            />
          </div>
        </form>
      </Dialog>

      {/* Accessible Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(companyToDelete)}
        onClose={() => setCompanyToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Remove Custom Company?"
        description={
          companyToDelete
            ? `Remove ${companyToDelete.name} from your target company directory? You can always add it back later.`
            : ''
        }
        confirmLabel="Remove Company"
        cancelLabel="Cancel"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
