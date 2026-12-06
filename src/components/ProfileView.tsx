import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { ProfileRecord } from '../types/career';
import type { ProfileUpdateInput } from '../lib/schemas';
import {
  computeProfileCompleteness,
  validateProfileForm,
  type ProfileFieldErrors,
  type ProfileFormFields,
} from '../lib/profile-validation';
import { Badge, Button, Card, ConfirmDialog, PageHeader, useToast } from './ui';

interface ProfileViewProps {
  profile: ProfileRecord | null;
  email: string;
  isPreviewMode: boolean;
  onSaveProfile: (input: ProfileUpdateInput) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

const CONNECTED_MODULES = [
  { name: 'Resume Studio', detail: 'Pre-fills contact details, skills, and education' },
  { name: 'ATS Score Check', detail: 'Uses your target role to identify missing keywords' },
  { name: 'Skill Gap Analysis', detail: 'Compares your saved skills with your goal role' },
  { name: 'Career Roadmap', detail: 'Tailors weekly milestones to your experience level' },
  { name: 'Hiring Matches', detail: 'Matches employers from our verified hiring directory' },
] as const;

function profileToFormFields(profile: ProfileRecord | null): ProfileFormFields {
  return {
    fullName: profile?.fullName || '',
    phone: profile?.phone || '',
    targetRole: profile?.targetRole || '',
    education: profile?.education || '',
    skillsText: (profile?.skills || []).join(', '),
    experience: profile?.experience || '',
    linkedin: profile?.linkedin || '',
    github: profile?.github || '',
  };
}

export function ProfileView({
  profile,
  email,
  isPreviewMode,
  onSaveProfile,
  onDeleteAccount,
}: ProfileViewProps) {
  const toast = useToast();
  const initialFields = useMemo(() => profileToFormFields(profile), [profile]);

  const [fields, setFields] = useState<ProfileFormFields>(initialFields);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setFields(initialFields);
    setFieldErrors({});
    setErrorMessage(null);
  }, [initialFields]);

  const isDirty = useMemo(() => {
    return (Object.keys(initialFields) as Array<keyof ProfileFormFields>).some(
      (key) => fields[key].trim() !== initialFields[key].trim()
    );
  }, [fields, initialFields]);

  const completeness = useMemo(() => computeProfileCompleteness(fields), [fields]);

  const updateField = <K extends keyof ProfileFormFields>(key: K, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleDiscard = () => {
    setFields(initialFields);
    setFieldErrors({});
    setErrorMessage(null);
    toast.info('Changes discarded', 'Restored your last saved profile details.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const validationErrors = validateProfileForm(fields);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      toast.error('Please check highlighted fields', 'Fix the marked fields before saving.');
      return;
    }

    const skills = fields.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await onSaveProfile({
        fullName: fields.fullName.trim(),
        phone: fields.phone.trim(),
        targetRole: fields.targetRole.trim(),
        education: fields.education.trim(),
        skills,
        experience: fields.experience.trim(),
        linkedin: fields.linkedin.trim(),
        github: fields.github.trim(),
      });
      setFieldErrors({});
      toast.success(
        'Profile saved',
        isPreviewMode
          ? 'Updated for your preview session. Sign in with Google anytime to save permanently.'
          : 'Your career profile is synced across the workspace.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save your profile right now.';
      setErrorMessage(msg);
      toast.error('Could not save profile', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    setErrorMessage(null);
    try {
      await onDeleteAccount();
      setConfirmDeleteOpen(false);
      toast.info('Account data deleted', 'Your saved workspace data has been erased.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete account right now.';
      setErrorMessage(msg);
      toast.error('Could not delete account', msg);
      setDeleting(false);
    }
  };

  const inputBaseClass =
    'mt-1.5 w-full rounded-xl border bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 transition-colors focus:outline-none focus:border-[var(--accent-ink)]';

  const getInputClass = (field: keyof ProfileFormFields) =>
    `${inputBaseClass} ${
      fieldErrors[field]
        ? 'border-[#D93025] dark:border-[#F28B82]'
        : 'border-[var(--border-strong)]'
    }`;

  return (
    <div className="space-y-7 pb-12">
      <PageHeader
        title="Career Profile"
        subtitle="Keep your core details updated once — every tool in your workspace reads from this profile automatically."
        actions={
          isDirty ? (
            <Badge variant="warning" size="md">
              You have unsaved changes
            </Badge>
          ) : (
            <Badge variant="success" size="md">
              {isPreviewMode ? 'Preview synced' : 'All changes saved'}
            </Badge>
          )
        }
      />

      {/* Balanced 2-Column Asymmetric Antigravity Layout (8 cols Form + 4 cols Sticky Summary) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card variant="default" radius="lg" padding="lg">
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                    Personal &amp; Career Details
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Fields marked with <span className="text-[#D93025] dark:text-[#F28B82]">*</span>{' '}
                    are required.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-fullname"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Full Name{' '}
                    <span className="text-[#D93025] dark:text-[#F28B82]" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    required
                    value={fields.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="e.g. Asha Rao"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={fieldErrors.fullName ? 'profile-fullname-error' : undefined}
                    className={getInputClass('fullName')}
                  />
                  {fieldErrors.fullName && (
                    <p
                      id="profile-fullname-error"
                      role="alert"
                      className="mt-1.5 text-xs text-[#C5221F] dark:text-[#F28B82]"
                    >
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profile-email"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Account Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={email}
                    disabled
                    className="mt-1.5 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-muted)] cursor-not-allowed"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-role"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Target Role{' '}
                    <span className="text-[#D93025] dark:text-[#F28B82]" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="profile-role"
                    type="text"
                    required
                    value={fields.targetRole}
                    onChange={(e) => updateField('targetRole', e.target.value)}
                    placeholder="e.g. Full-Stack Software Engineer"
                    aria-invalid={Boolean(fieldErrors.targetRole)}
                    aria-describedby={fieldErrors.targetRole ? 'profile-role-error' : undefined}
                    className={getInputClass('targetRole')}
                  />
                  {fieldErrors.targetRole && (
                    <p
                      id="profile-role-error"
                      role="alert"
                      className="mt-1.5 text-xs text-[#C5221F] dark:text-[#F28B82]"
                    >
                      {fieldErrors.targetRole}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profile-phone"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Phone Number
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={fields.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="+91 98765 43210"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? 'profile-phone-error' : undefined}
                    className={getInputClass('phone')}
                  />
                  {fieldErrors.phone && (
                    <p
                      id="profile-phone-error"
                      role="alert"
                      className="mt-1.5 text-xs text-[#C5221F] dark:text-[#F28B82]"
                    >
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profile-linkedin"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    LinkedIn URL
                  </label>
                  <input
                    id="profile-linkedin"
                    type="url"
                    value={fields.linkedin}
                    onChange={(e) => updateField('linkedin', e.target.value)}
                    placeholder="https://linkedin.com/in/your-name"
                    aria-invalid={Boolean(fieldErrors.linkedin)}
                    aria-describedby={fieldErrors.linkedin ? 'profile-linkedin-error' : undefined}
                    className={getInputClass('linkedin')}
                  />
                  {fieldErrors.linkedin && (
                    <p
                      id="profile-linkedin-error"
                      role="alert"
                      className="mt-1.5 text-xs text-[#C5221F] dark:text-[#F28B82]"
                    >
                      {fieldErrors.linkedin}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profile-github"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    GitHub / Portfolio URL
                  </label>
                  <input
                    id="profile-github"
                    type="url"
                    value={fields.github}
                    onChange={(e) => updateField('github', e.target.value)}
                    placeholder="https://github.com/your-handle"
                    aria-invalid={Boolean(fieldErrors.github)}
                    aria-describedby={fieldErrors.github ? 'profile-github-error' : undefined}
                    className={getInputClass('github')}
                  />
                  {fieldErrors.github && (
                    <p
                      id="profile-github-error"
                      role="alert"
                      className="mt-1.5 text-xs text-[#C5221F] dark:text-[#F28B82]"
                    >
                      {fieldErrors.github}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-skills"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  Skills (comma-separated)
                </label>
                <input
                  id="profile-skills"
                  type="text"
                  value={fields.skillsText}
                  onChange={(e) => updateField('skillsText', e.target.value)}
                  placeholder="TypeScript, React, Node.js, SQL, System Design"
                  className={getInputClass('skillsText')}
                />
              </div>

              <div>
                <label
                  htmlFor="profile-education"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  Education Summary
                </label>
                <input
                  id="profile-education"
                  type="text"
                  value={fields.education}
                  onChange={(e) => updateField('education', e.target.value)}
                  placeholder="B.Tech in Computer Science, PES University (2024)"
                  className={getInputClass('education')}
                />
              </div>

              <div>
                <label
                  htmlFor="profile-experience"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  Experience Overview
                </label>
                <textarea
                  id="profile-experience"
                  rows={3}
                  value={fields.experience}
                  onChange={(e) => updateField('experience', e.target.value)}
                  placeholder="Brief overview of your roles, internships, or key projects"
                  className={getInputClass('experience')}
                />
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-4 py-3 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
                >
                  {errorMessage}
                </p>
              )}

              <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[var(--text-muted)]">
                  {isDirty
                    ? 'You have unsaved changes in your profile.'
                    : 'Everything matches your last saved profile.'}
                </p>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={!isDirty || saving}
                    onClick={handleDiscard}
                    leftIcon={<RotateCcw className="h-4 w-4" strokeWidth={1.5} />}
                  >
                    Discard Changes
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={saving}
                    leftIcon={<Save className="h-4 w-4" strokeWidth={1.5} />}
                  >
                    {saving ? 'Saving...' : 'Save Profile'}
                  </Button>
                </div>
              </div>
            </form>
          </Card>

          {/* Privacy & Account Deletion */}
          <Card as="section" variant="default" radius="lg" padding="md">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Privacy &amp; Personal Data
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              {isPreviewMode
                ? 'You are exploring Interactive Preview. Your sample edits stay only in this browser tab until you sign in with Google to save your progress.'
                : 'Permanently erase your saved profile, resumes, ATS reports, roadmaps, AI chat history, and custom company entries from your account.'}
            </p>

            {!isPreviewMode && (
              <div className="mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDeleteOpen(true)}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  className="text-[#C5221F] border-[#EA4335]/35 hover:bg-[#FCE8E6]/60 dark:text-[#F28B82] dark:border-[#F28B82]/30 dark:hover:bg-[#EA4335]/10"
                >
                  Delete My Account &amp; Data
                </Button>
              </div>
            )}
          </Card>
        </div>

        {/* Sticky Profile Completeness & Sync Status Sidebar Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <Card variant="subtle" radius="lg" padding="md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                  Profile Completeness
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {completeness.completedCount} of {completeness.totalCount} key details filled
                </p>
              </div>
              <span className="font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
                {completeness.percentage}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuenow={completeness.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Profile completeness"
              className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
            >
              <div
                className="h-full rounded-full bg-[var(--cta-primary-bg)] transition-all duration-300"
                style={{ width: `${completeness.percentage}%` }}
              />
            </div>

            <ul className="mt-4 space-y-2">
              {completeness.items.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center gap-2 text-xs text-[var(--text-primary)]"
                >
                  {item.done ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-[#137333] dark:text-[#81C995]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  )}
                  <span className={item.done ? '' : 'text-[var(--text-muted)]'}>{item.label}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Sync Status
                </h3>
                <Badge variant={isPreviewMode ? 'neutral' : 'accent'} size="sm">
                  {isPreviewMode ? 'Preview session' : 'Cloud synced'}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                Updates here flow automatically into these five tools:
              </p>

              <ul className="mt-3.5 space-y-2.5">
                {CONNECTED_MODULES.map((mod) => (
                  <li
                    key={mod.name}
                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5"
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{mod.name}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      {mod.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete your account and saved data?"
        description="This permanently erases your profile, resumes, ATS reports, skill gaps, roadmaps, and saved companies. This action cannot be undone."
        confirmLabel={deleting ? 'Deleting...' : 'Delete Permanently'}
        cancelLabel="Keep My Data"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
