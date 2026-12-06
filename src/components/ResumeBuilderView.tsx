import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Download, ArrowRight, Save, RefreshCw, FilePlus2 } from 'lucide-react';
import type { ResumeContent, ResumeTemplateId } from '../lib/schemas';
import type { ProfileRecord, ResumeRecord } from '../types/career';
import { hasProfileResumeDrift, syncProfileIntoResumeContent } from '../lib/career-tools';
import { ResumeLayoutPicker } from './ResumeLayoutPicker';
import { ResumePreviewSheet } from './ResumePreviewSheet';
import { Badge, Button, Card, PageHeader, useToast } from './ui';

interface ResumeBuilderViewProps {
  profile: ProfileRecord | null;
  editingResume: ResumeRecord | null;
  latestResume: ResumeRecord | null;
  onBuildResume: (params: {
    title: string;
    content: ResumeContent;
    improveWithAi: boolean;
    editingId?: number;
  }) => Promise<ResumeRecord>;
  onDownloadPdf: (resume: ResumeRecord | { content: ResumeContent }) => Promise<void>;
  onOpenAnalysis: (resumeId: number) => void;
}

const DRAFT_STORAGE_KEY = 'ai_career_assistant_resume_draft_v1';

function createBlankContent(profile: ProfileRecord | null): ResumeContent {
  return {
    templateId: 'classic-executive',
    personal: {
      fullName: profile?.fullName || '',
      email: '',
      phone: profile?.phone || '',
      location: '',
      linkedin: profile?.linkedin || '',
      github: profile?.github || '',
      targetRole: profile?.targetRole || '',
    },
    summary: '',
    skills: profile?.skills ? [...profile.skills] : [],
    experience: [
      {
        company: '',
        role: '',
        duration: '',
        bullets: [''],
      },
    ],
    projects: [
      {
        name: '',
        techStack: '',
        description: '',
        link: '',
      },
    ],
    education: [
      {
        institution: '',
        degree: '',
        year: '',
        score: '',
      },
    ],
    achievements: [''],
  };
}

export function ResumeBuilderView({
  profile,
  editingResume,
  latestResume,
  onBuildResume,
  onDownloadPdf,
  onOpenAnalysis,
}: ResumeBuilderViewProps) {
  const toast = useToast();
  const initialResume = editingResume ?? latestResume;
  const [title, setTitle] = useState(() => initialResume?.title || '');
  const [content, setContent] = useState<ResumeContent>(() => {
    if (initialResume) return initialResume.content;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) return JSON.parse(raw) as ResumeContent;
      } catch {
        // ignore bad draft
      }
    }
    return createBlankContent(profile);
  });
  const [skillsInput, setSkillsInput] = useState(() => content.skills.join(', '));
  const [improveWithAi, setImproveWithAi] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savedResume, setSavedResume] = useState<ResumeRecord | null>(initialResume);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const profileDrift = useMemo(
    () => hasProfileResumeDrift(profile, content),
    [profile, content]
  );

  const handleSyncFromProfile = () => {
    if (!profile) {
      toast.info('No profile details found', 'Update your Career Profile first to sync details here.');
      return;
    }
    const synced = syncProfileIntoResumeContent(profile, content);
    setContent(synced);
    setSkillsInput(synced.skills.join(', '));
    setError(null);
    toast.success(
      'Synced from Career Profile',
      'Updated contact details, target role, and skills in your active resume draft.'
    );
  };

  const handleStartBlank = () => {
    const blank = createBlankContent(profile);
    setSavedResume(null);
    setTitle('');
    setContent(blank);
    setSkillsInput(blank.skills.join(', '));
    setError(null);
    setSuccessMsg(null);
  };

  useEffect(() => {
    if (editingResume) {
      setTitle(editingResume.title);
      setContent(editingResume.content);
      setSkillsInput(editingResume.content.skills.join(', '));
      setSavedResume(editingResume);
    }
  }, [editingResume]);

  // Auto-save form drafts locally so page reload never loses typing
  useEffect(() => {
    if (!editingResume && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(content));
      } catch {
        // ignore quota errors
      }
    }
  }, [content, editingResume]);

  const updatePersonal = (field: keyof ResumeContent['personal'], value: string) => {
    setContent((prev) => ({
      ...prev,
      personal: { ...prev.personal, [field]: value },
    }));
  };

  const handleSkillsChange = (value: string) => {
    setSkillsInput(value);
    const parsedSkills = value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setContent((prev) => ({ ...prev, skills: parsedSkills }));
  };

  const buildCleanedContent = (): ResumeContent => ({
    templateId: content.templateId ?? 'classic-executive',
    personal: {
      fullName: content.personal.fullName.trim(),
      email: content.personal.email.trim(),
      phone: content.personal.phone.trim(),
      location: content.personal.location.trim(),
      linkedin: content.personal.linkedin.trim(),
      github: content.personal.github.trim(),
      targetRole: content.personal.targetRole.trim(),
    },
    summary: content.summary.trim(),
    skills: content.skills.map((s) => s.trim()).filter(Boolean),
    experience: content.experience
      .filter((e) => e.company.trim() && e.role.trim())
      .map((e) => ({
        company: e.company.trim(),
        role: e.role.trim(),
        duration: e.duration.trim(),
        bullets: e.bullets.map((b) => b.trim()).filter(Boolean),
      })),
    projects: content.projects
      .filter((p) => p.name.trim())
      .map((p) => ({
        name: p.name.trim(),
        techStack: p.techStack.trim(),
        description: p.description.trim(),
        link: p.link.trim(),
      })),
    education: content.education
      .filter((ed) => ed.institution.trim() && ed.degree.trim())
      .map((ed) => ({
        institution: ed.institution.trim(),
        degree: ed.degree.trim(),
        year: ed.year.trim(),
        score: ed.score.trim(),
      })),
    achievements: content.achievements.map((a) => a.trim()).filter(Boolean),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleaned = buildCleanedContent();
    if (!cleaned.personal.fullName) {
      setError('Please enter your full name before saving your resume.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onBuildResume({
        title:
          title.trim() ||
          `${cleaned.personal.fullName}${
            cleaned.personal.targetRole ? ` — ${cleaned.personal.targetRole}` : ' Resume'
          }`,
        content: cleaned,
        improveWithAi,
        editingId: savedResume?.id,
      });
      setSavedResume(result);
      setTitle(result.title);
      setContent(result.content);
      setSkillsInput(result.content.skills.join(', '));
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
      const message = improveWithAi
        ? 'Resume saved with polished wording using only your facts. Download your ATS PDF or run analysis.'
        : 'Resume saved cleanly. Download your ATS PDF or run analysis.';
      setSuccessMsg(message);
      toast.success('Resume saved', message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save resume right now.';
      setError(msg);
      toast.error('Could not save resume', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePdfClick = async () => {
    setError(null);
    const cleaned = buildCleanedContent();
    if (!cleaned.personal.fullName) {
      setError('Please enter your full name before exporting an ATS PDF.');
      return;
    }
    setDownloadingPdf(true);
    try {
      const hasTemplateChanged =
        savedResume && (savedResume.content.templateId ?? 'classic-executive') !== cleaned.templateId;
      await onDownloadPdf(savedResume && !hasTemplateChanged ? savedResume : { content: cleaned });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download PDF right now.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const fieldClass =
    'w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 transition-colors focus:border-[var(--accent-ink)] focus:outline-none';

  const labelClass = 'block text-xs font-medium text-[var(--text-primary)]';

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Resume Builder"
        subtitle="Fill in the 7 structured sections below. AI polishes clarity strictly from your facts and exports a clean single-column ATS PDF."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {profile && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSyncFromProfile}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Sync from Profile
              </Button>
            )}
            {savedResume && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleStartBlank}
                leftIcon={<FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Start Blank
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              loading={downloadingPdf}
              onClick={handlePdfClick}
              leftIcon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              {downloadingPdf ? 'Generating...' : 'Download PDF'}
            </Button>
            {savedResume && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onOpenAnalysis(savedResume.id)}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />}
              >
                Analyze Resume
              </Button>
            )}
          </div>
        }
      />

      {/* Profile-to-Resume Drift Banner (FRM-001) */}
      {profile && profileDrift.hasDrift && (
        <div
          role="status"
          data-testid="profile-sync-banner"
          className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Badge variant="accent" size="sm">
              Profile Updated
            </Badge>
            <p className="text-xs leading-relaxed text-[var(--text-primary)]">
              Your Career Profile has newer details (
              <span className="font-semibold">{profileDrift.changedFields.join(', ')}</span>) than
              this resume draft.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSyncFromProfile}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />}
            className="self-start sm:self-auto"
          >
            Sync from Profile
          </Button>
        </div>
      )}

      <ResumeLayoutPicker
        selectedId={(content.templateId ?? 'classic-executive') as ResumeTemplateId}
        onSelect={(templateId) => setContent((prev) => ({ ...prev, templateId }))}
      />

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Form Column */}
        <form onSubmit={handleSubmit} className="space-y-6 xl:col-span-7">
          {/* Section 1: Personal */}
          <Card as="section" variant="default" radius="lg" padding="md" className="space-y-4">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              01. Personal Details
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="rb-title" className={labelClass}>
                  Resume Title
                </label>
                <input
                  id="rb-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Asha Rao — Full-Stack Engineer"
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div>
                <label htmlFor="rb-fullname" className={labelClass}>
                  Full Name <span className="text-[#D93025] dark:text-[#F28B82]">*</span>
                </label>
                <input
                  id="rb-fullname"
                  type="text"
                  required
                  value={content.personal.fullName}
                  onChange={(e) => updatePersonal('fullName', e.target.value)}
                  placeholder="Asha Rao"
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div>
                <label htmlFor="rb-role" className={labelClass}>
                  Target Role
                </label>
                <input
                  id="rb-role"
                  type="text"
                  value={content.personal.targetRole}
                  onChange={(e) => updatePersonal('targetRole', e.target.value)}
                  placeholder="Full-Stack Software Engineer"
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div>
                <label htmlFor="rb-email" className={labelClass}>
                  Email
                </label>
                <input
                  id="rb-email"
                  type="email"
                  value={content.personal.email}
                  onChange={(e) => updatePersonal('email', e.target.value)}
                  placeholder="asha.rao@example.com"
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div>
                <label htmlFor="rb-phone" className={labelClass}>
                  Phone
                </label>
                <input
                  id="rb-phone"
                  type="text"
                  value={content.personal.phone}
                  onChange={(e) => updatePersonal('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div>
                <label htmlFor="rb-location" className={labelClass}>
                  Location
                </label>
                <input
                  id="rb-location"
                  type="text"
                  value={content.personal.location}
                  onChange={(e) => updatePersonal('location', e.target.value)}
                  placeholder="Bengaluru, India"
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div>
                <label htmlFor="rb-linkedin" className={labelClass}>
                  LinkedIn
                </label>
                <input
                  id="rb-linkedin"
                  type="text"
                  value={content.personal.linkedin}
                  onChange={(e) => updatePersonal('linkedin', e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="rb-github" className={labelClass}>
                  GitHub / Portfolio
                </label>
                <input
                  id="rb-github"
                  type="text"
                  value={content.personal.github}
                  onChange={(e) => updatePersonal('github', e.target.value)}
                  placeholder="https://github.com/..."
                  className={`mt-1.5 ${fieldClass}`}
                />
              </div>
            </div>
          </Card>

          {/* Section 2 & 3: Summary & Skills */}
          <Card as="section" variant="default" radius="lg" padding="md" className="space-y-4">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              02. Summary &amp; 03. Skills
            </h2>
            <div>
              <label htmlFor="rb-summary" className={labelClass}>
                Professional Summary
              </label>
              <textarea
                id="rb-summary"
                rows={3}
                value={content.summary}
                onChange={(e) => setContent((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Write 2–3 concise lines covering your experience, core stack, and measurable impact."
                className={`mt-1.5 ${fieldClass}`}
              />
            </div>

            <div>
              <label htmlFor="rb-skills" className={labelClass}>
                Skills (comma-separated)
              </label>
              <input
                id="rb-skills"
                type="text"
                value={skillsInput}
                onChange={(e) => handleSkillsChange(e.target.value)}
                placeholder="TypeScript, React, Next.js, SQL, Node.js"
                className={`mt-1.5 ${fieldClass}`}
              />
            </div>
          </Card>

          {/* Section 4: Experience */}
          <Card as="section" variant="default" radius="lg" padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                04. Experience
              </h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setContent((p) => ({
                    ...p,
                    experience: [
                      ...p.experience,
                      { company: '', role: '', duration: '', bullets: [''] },
                    ],
                  }))
                }
                leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Add Role
              </Button>
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {content.experience.map((exp, idx) => (
                <div key={idx} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Role #{idx + 1}
                    </span>
                    {content.experience.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove experience ${idx + 1}`}
                        onClick={() =>
                          setContent((p) => ({
                            ...p,
                            experience: p.experience.filter((_, i) => i !== idx),
                          }))
                        }
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[#C5221F] dark:hover:text-[#F28B82] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      aria-label={`Company for role ${idx + 1}`}
                      value={exp.company}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          experience: p.experience.map((item, i) =>
                            i === idx ? { ...item, company: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Company"
                      className={fieldClass}
                    />
                    <input
                      type="text"
                      aria-label={`Title for role ${idx + 1}`}
                      value={exp.role}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          experience: p.experience.map((item, i) =>
                            i === idx ? { ...item, role: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Role / Title"
                      className={fieldClass}
                    />
                    <input
                      type="text"
                      aria-label={`Duration for role ${idx + 1}`}
                      value={exp.duration}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          experience: p.experience.map((item, i) =>
                            i === idx ? { ...item, duration: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="2024 – Present"
                      className={fieldClass}
                    />
                  </div>
                  <textarea
                    rows={3}
                    aria-label={`Bullets for role ${idx + 1}`}
                    value={exp.bullets.join('\n')}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        experience: p.experience.map((item, i) =>
                          i === idx ? { ...item, bullets: e.target.value.split('\n') } : item
                        ),
                      }))
                    }
                    placeholder="One achievement per line (include real numbers where available)"
                    className={fieldClass}
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* Section 5: Projects */}
          <Card as="section" variant="default" radius="lg" padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                05. Projects
              </h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setContent((p) => ({
                    ...p,
                    projects: [
                      ...p.projects,
                      { name: '', techStack: '', description: '', link: '' },
                    ],
                  }))
                }
                leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Add Project
              </Button>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {content.projects.map((proj, idx) => (
                <div key={idx} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Project #{idx + 1}
                    </span>
                    {content.projects.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove project ${idx + 1}`}
                        onClick={() =>
                          setContent((p) => ({
                            ...p,
                            projects: p.projects.filter((_, i) => i !== idx),
                          }))
                        }
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[#C5221F] dark:hover:text-[#F28B82] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      aria-label={`Project ${idx + 1} name`}
                      value={proj.name}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          projects: p.projects.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Project name"
                      className={fieldClass}
                    />
                    <input
                      type="text"
                      aria-label={`Project ${idx + 1} tech stack`}
                      value={proj.techStack}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          projects: p.projects.map((item, i) =>
                            i === idx ? { ...item, techStack: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Tech stack (e.g. React, Node.js, SQL)"
                      className={fieldClass}
                    />
                  </div>
                  <textarea
                    rows={2}
                    aria-label={`Project ${idx + 1} description`}
                    value={proj.description}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        projects: p.projects.map((item, i) =>
                          i === idx ? { ...item, description: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="What you built and what problem it solved"
                    className={fieldClass}
                  />
                  <input
                    type="text"
                    aria-label={`Project ${idx + 1} link`}
                    value={proj.link}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        projects: p.projects.map((item, i) =>
                          i === idx ? { ...item, link: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Optional GitHub or live URL"
                    className={fieldClass}
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* Section 6 & 7: Education & Achievements */}
          <Card as="section" variant="default" radius="lg" padding="md" className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  06. Education
                </h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setContent((p) => ({
                      ...p,
                      education: [
                        ...p.education,
                        { institution: '', degree: '', year: '', score: '' },
                      ],
                    }))
                  }
                  leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
                >
                  Add Education
                </Button>
              </div>
              <div className="mt-3 space-y-3">
                {content.education.map((edu, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <input
                      type="text"
                      aria-label={`Institution ${idx + 1}`}
                      value={edu.institution}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          education: p.education.map((item, i) =>
                            i === idx ? { ...item, institution: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="University / College"
                      className={`sm:col-span-2 ${fieldClass}`}
                    />
                    <input
                      type="text"
                      aria-label={`Degree ${idx + 1}`}
                      value={edu.degree}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          education: p.education.map((item, i) =>
                            i === idx ? { ...item, degree: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Degree"
                      className={fieldClass}
                    />
                    <input
                      type="text"
                      aria-label={`Year ${idx + 1}`}
                      value={edu.year}
                      onChange={(e) =>
                        setContent((p) => ({
                          ...p,
                          education: p.education.map((item, i) =>
                            i === idx ? { ...item, year: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Year / CGPA"
                      className={fieldClass}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-5">
              <label
                htmlFor="rb-achievements"
                className="block font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
              >
                07. Achievements &amp; Certifications
              </label>
              <textarea
                id="rb-achievements"
                rows={3}
                value={content.achievements.join('\n')}
                onChange={(e) =>
                  setContent((p) => ({ ...p, achievements: e.target.value.split('\n') }))
                }
                placeholder="One achievement or certification per line"
                className={`mt-2 ${fieldClass}`}
              />
            </div>
          </Card>

          {/* Submit bar */}
          <Card variant="default" radius="lg" padding="md" className="space-y-4">
            <label htmlFor="rb-improve-ai" className="flex items-start gap-3 cursor-pointer">
              <input
                id="rb-improve-ai"
                type="checkbox"
                checked={improveWithAi}
                onChange={(e) => setImproveWithAi(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--cta-primary-bg)]"
              />
              <span className="text-sm text-[var(--text-primary)]">
                <span className="font-semibold">
                  Polish summary, projects, and bullets with AI
                </span>
                <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                  Refines ATS clarity strictly from your facts — never invents companies or numbers.
                </span>
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-3.5 py-2.5 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
              >
                {error}
              </p>
            )}
            {successMsg && (
              <p
                role="status"
                className="rounded-xl border border-[#1E8E3E]/25 bg-[#E6F4EA]/60 px-3.5 py-2.5 text-sm text-[#137333] dark:border-[#81C995]/25 dark:bg-[#1E8E3E]/10 dark:text-[#81C995]"
              >
                {successMsg}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              leftIcon={<Save className="h-4 w-4" strokeWidth={1.5} />}
              className="w-full"
            >
              {submitting
                ? improveWithAi
                  ? 'Polishing & Saving Resume...'
                  : 'Saving Resume...'
                : improveWithAi
                  ? 'Save & Polish Resume with AI'
                  : 'Save Resume Draft'}
            </Button>
          </Card>
        </form>

        {/* Right: Single-Column Live ATS Preview framed inside Dark-Mode Drafting Mat */}
        <aside className="xl:col-span-5">
          <ResumePreviewSheet content={content} />
        </aside>
      </div>
    </div>
  );
}
