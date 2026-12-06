import React, { useId, useMemo, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import type { ResumeContent } from '../lib/schemas';
import type { QuickEditSectionKey } from '../lib/resume-patcher';
import { Button } from './ui';

interface InlineResumeQuickEditorProps {
  resumeContent: ResumeContent;
  initialSection: QuickEditSectionKey;
  contextHint: string;
  saving: boolean;
  onSave: (nextContent: ResumeContent, summaryLabel: string) => Promise<void>;
  onCancel: () => void;
}

const SECTION_TABS: { id: QuickEditSectionKey; label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'skills', label: 'Skills' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'education', label: 'Education' },
  { id: 'achievements', label: 'Achievements' },
];

export function InlineResumeQuickEditor({
  resumeContent,
  initialSection,
  contextHint,
  saving,
  onSave,
  onCancel,
}: InlineResumeQuickEditorProps) {
  const uid = useId();
  const hintLower = contextHint.toLowerCase();

  const defaultExpIdx = useMemo(() => {
    const matched = resumeContent.experience.findIndex(
      (exp) =>
        (exp.company && hintLower.includes(exp.company.toLowerCase())) ||
        (exp.role && hintLower.includes(exp.role.toLowerCase()))
    );
    return matched >= 0 ? matched : 0;
  }, [resumeContent.experience, hintLower]);

  const defaultProjIdx = useMemo(() => {
    const matched = resumeContent.projects.findIndex(
      (proj) => proj.name && hintLower.includes(proj.name.toLowerCase())
    );
    return matched >= 0 ? matched : 0;
  }, [resumeContent.projects, hintLower]);

  const [section, setSection] = useState<QuickEditSectionKey>(initialSection);

  // Local editable drafts initialized from the live resume content
  const [summaryDraft, setSummaryDraft] = useState(resumeContent.summary);
  const [skillsDraft, setSkillsDraft] = useState<string[]>(resumeContent.skills);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [expIdx, setExpIdx] = useState(defaultExpIdx);
  const [expBulletsDraft, setExpBulletsDraft] = useState<string[][]>(() =>
    resumeContent.experience.map((e) => (e.bullets.length > 0 ? [...e.bullets] : ['']))
  );
  const [projIdx, setProjIdx] = useState(defaultProjIdx);
  const [projectsDraft, setProjectsDraft] = useState(() =>
    resumeContent.projects.map((p) => ({ ...p }))
  );
  const [educationDraft, setEducationDraft] = useState(() =>
    resumeContent.education.length > 0
      ? resumeContent.education.map((ed) => ({ ...ed }))
      : [{ institution: '', degree: '', year: '', score: '' }]
  );
  const [achievementsDraft, setAchievementsDraft] = useState<string[]>(
    resumeContent.achievements.length > 0 ? [...resumeContent.achievements] : ['']
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleAddSkillsFromInput = () => {
    const entries = newSkillInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length === 0) return;
    const seen = new Set(skillsDraft.map((s) => s.toLowerCase()));
    const next = [...skillsDraft];
    for (const item of entries) {
      if (!seen.has(item.toLowerCase())) {
        seen.add(item.toLowerCase());
        next.push(item);
      }
    }
    setSkillsDraft(next);
    setNewSkillInput('');
  };

  const handleSave = async () => {
    setLocalError(null);

    let nextContent: ResumeContent = { ...resumeContent };
    let label = 'Updated Resume';

    if (section === 'summary') {
      const cleaned = summaryDraft.trim();
      if (!cleaned) {
        setLocalError('Please enter summary text before saving.');
        return;
      }
      nextContent = { ...resumeContent, summary: cleaned };
      label = 'Updated Summary';
    } else if (section === 'skills') {
      const pendingFromInput = newSkillInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const merged = [...skillsDraft];
      const seen = new Set(merged.map((s) => s.toLowerCase()));
      for (const item of pendingFromInput) {
        if (!seen.has(item.toLowerCase())) {
          seen.add(item.toLowerCase());
          merged.push(item);
        }
      }
      nextContent = { ...resumeContent, skills: merged };
      label = 'Updated Skills';
    } else if (section === 'experience') {
      if (resumeContent.experience.length === 0) {
        setLocalError('Add an experience role in Resume Builder first, or switch to Summary/Skills.');
        return;
      }
      const nextExperience = resumeContent.experience.map((exp, idx) => ({
        ...exp,
        bullets: (expBulletsDraft[idx] ?? exp.bullets)
          .map((b) => b.trim())
          .filter(Boolean),
      }));
      nextContent = { ...resumeContent, experience: nextExperience };
      const editedExp = resumeContent.experience[expIdx];
      label = editedExp ? `Updated Experience · ${editedExp.company}` : 'Updated Experience';
    } else if (section === 'projects') {
      if (projectsDraft.length === 0) {
        setLocalError('Add a project in Resume Builder first, or switch to another section.');
        return;
      }
      nextContent = {
        ...resumeContent,
        projects: projectsDraft.map((p) => ({
          ...p,
          techStack: p.techStack.trim(),
          description: p.description.trim(),
          link: p.link.trim(),
        })),
      };
      const editedProj = projectsDraft[projIdx];
      label = editedProj ? `Updated Project · ${editedProj.name}` : 'Updated Projects';
    } else if (section === 'education') {
      const cleanedEducation = educationDraft
        .map((ed) => ({
          institution: ed.institution.trim(),
          degree: ed.degree.trim(),
          year: ed.year.trim(),
          score: ed.score.trim(),
        }))
        .filter((ed) => ed.institution || ed.degree);

      const incomplete = cleanedEducation.find((ed) => !ed.institution || !ed.degree);
      if (incomplete) {
        setLocalError('Please fill in both Institution and Degree for each education entry.');
        return;
      }
      if (cleanedEducation.length === 0) {
        setLocalError('Please enter at least one education entry (Institution and Degree).');
        return;
      }

      nextContent = {
        ...resumeContent,
        education: cleanedEducation,
      };
      label = 'Updated Education';
    } else if (section === 'achievements') {
      const cleaned = achievementsDraft.map((a) => a.trim()).filter(Boolean);
      nextContent = { ...resumeContent, achievements: cleaned };
      label = 'Updated Achievements';
    }

    await onSave(nextContent, label);
  };

  const currentExp = resumeContent.experience[expIdx];
  const currentExpBullets = expBulletsDraft[expIdx] ?? [];
  const currentProject = projectsDraft[projIdx];

  const inputCls =
    'rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 transition-colors focus:border-[var(--accent-ink)] focus:outline-none';

  const labelCls = 'block text-xs font-medium text-[var(--text-primary)]';

  return (
    <div className="mt-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Direct Resume Edit</p>
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Resume section to edit"
        >
          {SECTION_TABS.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setLocalError(null);
                  setSection(tab.id);
                }}
                className={`min-h-[32px] rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Editors (every label explicitly bound via htmlFor / id — A11Y-002) */}
      {section === 'summary' && (
        <div>
          <label htmlFor={`${uid}-summary`} className={labelCls}>
            Professional Summary
          </label>
          <textarea
            id={`${uid}-summary`}
            rows={3}
            value={summaryDraft}
            onChange={(e) => setSummaryDraft(e.target.value)}
            placeholder="Write a concise 2–3 sentence summary aligned with your target role..."
            className={`mt-1.5 w-full ${inputCls}`}
          />
        </div>
      )}

      {section === 'skills' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {skillsDraft.map((skill) => (
              <span
                key={skill}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-1.5 text-xs font-medium text-[var(--text-primary)]"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  aria-label={`Remove skill ${skill}`}
                  onClick={() =>
                    setSkillsDraft((prev) => prev.filter((item) => item !== skill))
                  }
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[#C5221F] dark:hover:text-[#F28B82] cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-new-skills`} className={labelCls}>
              Add Skills (comma-separated)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id={`${uid}-new-skills`}
                type="text"
                value={newSkillInput}
                onChange={(e) => setNewSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkillsFromInput();
                  }
                }}
                placeholder="e.g. Docker, Redis, CI/CD"
                className={`flex-1 ${inputCls}`}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddSkillsFromInput}
                leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Add
              </Button>
            </div>
          </div>
        </div>
      )}

      {section === 'experience' && (
        <div className="space-y-3">
          {resumeContent.experience.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No experience entries found on this resume yet. Switch tabs or open Resume Builder to
              add one.
            </p>
          ) : (
            <>
              {resumeContent.experience.length > 1 && (
                <div>
                  <label htmlFor={`${uid}-exp-select`} className={labelCls}>
                    Experience Entry
                  </label>
                  <select
                    id={`${uid}-exp-select`}
                    value={expIdx}
                    onChange={(e) => setExpIdx(Number(e.target.value))}
                    className={`mt-1.5 w-full ${inputCls}`}
                  >
                    {resumeContent.experience.map((exp, idx) => (
                      <option key={`${exp.company}-${idx}`} value={idx}>
                        {exp.role} · {exp.company}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {currentExp && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Bullets — {currentExp.role} at {currentExp.company}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setExpBulletsDraft((prev) =>
                          prev.map((list, idx) => (idx === expIdx ? [...list, ''] : list))
                        )
                      }
                      leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    >
                      Add Bullet
                    </Button>
                  </div>
                  {currentExpBullets.map((bullet, bIdx) => (
                    <div key={bIdx} className="flex items-start gap-2">
                      <label htmlFor={`${uid}-exp-bullet-${bIdx}`} className="sr-only">
                        Experience bullet {bIdx + 1}
                      </label>
                      <textarea
                        id={`${uid}-exp-bullet-${bIdx}`}
                        rows={2}
                        value={bullet}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setExpBulletsDraft((prev) =>
                            prev.map((list, i) =>
                              i === expIdx
                                ? list.map((b, j) => (j === bIdx ? nextVal : b))
                                : list
                            )
                          );
                        }}
                        placeholder="Action verb + what you built + measurable metric..."
                        className={`flex-1 ${inputCls}`}
                      />
                      {currentExpBullets.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove bullet ${bIdx + 1}`}
                          onClick={() =>
                            setExpBulletsDraft((prev) =>
                              prev.map((list, i) =>
                                i === expIdx ? list.filter((_, j) => j !== bIdx) : list
                              )
                            )
                          }
                          className="mt-1 inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[#C5221F] dark:hover:text-[#F28B82] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {section === 'projects' && (
        <div className="space-y-3">
          {projectsDraft.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No projects found on this resume yet. Switch tabs or open Resume Builder to add one.
            </p>
          ) : (
            <>
              {projectsDraft.length > 1 && (
                <div>
                  <label htmlFor={`${uid}-proj-select`} className={labelCls}>
                    Project
                  </label>
                  <select
                    id={`${uid}-proj-select`}
                    value={projIdx}
                    onChange={(e) => setProjIdx(Number(e.target.value))}
                    className={`mt-1.5 w-full ${inputCls}`}
                  >
                    {projectsDraft.map((p, idx) => (
                      <option key={`${p.name}-${idx}`} value={idx}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {currentProject && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor={`${uid}-proj-desc`} className={labelCls}>
                      Description — {currentProject.name}
                    </label>
                    <textarea
                      id={`${uid}-proj-desc`}
                      rows={3}
                      value={currentProject.description}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProjectsDraft((prev) =>
                          prev.map((p, i) => (i === projIdx ? { ...p, description: val } : p))
                        );
                      }}
                      className={`mt-1.5 w-full ${inputCls}`}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${uid}-proj-stack`} className={labelCls}>
                        Tech Stack
                      </label>
                      <input
                        id={`${uid}-proj-stack`}
                        type="text"
                        value={currentProject.techStack}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProjectsDraft((prev) =>
                            prev.map((p, i) => (i === projIdx ? { ...p, techStack: val } : p))
                          );
                        }}
                        className={`mt-1.5 w-full ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-proj-link`} className={labelCls}>
                        Live Demo / Repo URL
                      </label>
                      <input
                        id={`${uid}-proj-link`}
                        type="text"
                        value={currentProject.link}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProjectsDraft((prev) =>
                            prev.map((p, i) => (i === projIdx ? { ...p, link: val } : p))
                          );
                        }}
                        placeholder="https://..."
                        className={`mt-1.5 w-full ${inputCls}`}
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {section === 'education' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-primary)]">
              Education, CGPA / Score &amp; Dates
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setEducationDraft((prev) => [
                  ...prev,
                  { institution: '', degree: '', year: '', score: '' },
                ])
              }
              leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              Add Education
            </Button>
          </div>

          {educationDraft.map((edu, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Education Entry {idx + 1}
                </span>
                {educationDraft.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove education entry ${idx + 1}`}
                    onClick={() =>
                      setEducationDraft((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[#C5221F] dark:hover:text-[#F28B82] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${uid}-edu-inst-${idx}`} className={labelCls}>
                    Institution / University
                  </label>
                  <input
                    id={`${uid}-edu-inst-${idx}`}
                    type="text"
                    value={edu.institution}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEducationDraft((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, institution: val } : item
                        )
                      );
                    }}
                    placeholder="e.g. PES University"
                    className={`mt-1.5 w-full ${inputCls}`}
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-edu-degree-${idx}`} className={labelCls}>
                    Degree &amp; Relevant Coursework
                  </label>
                  <input
                    id={`${uid}-edu-degree-${idx}`}
                    type="text"
                    value={edu.degree}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEducationDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, degree: val } : item))
                      );
                    }}
                    placeholder="e.g. B.Tech Computer Science (DSA, DBMS, ML)"
                    className={`mt-1.5 w-full ${inputCls}`}
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-edu-year-${idx}`} className={labelCls}>
                    Graduation Year / Dates
                  </label>
                  <input
                    id={`${uid}-edu-year-${idx}`}
                    type="text"
                    value={edu.year}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEducationDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, year: val } : item))
                      );
                    }}
                    placeholder="e.g. 2020 – 2024"
                    className={`mt-1.5 w-full ${inputCls}`}
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-edu-score-${idx}`} className={labelCls}>
                    GPA / CGPA / Percentage
                  </label>
                  <input
                    id={`${uid}-edu-score-${idx}`}
                    type="text"
                    value={edu.score}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEducationDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, score: val } : item))
                      );
                    }}
                    placeholder="e.g. 8.7 CGPA / 3.8 GPA"
                    className={`mt-1.5 w-full ${inputCls}`}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'achievements' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-primary)]">
              Achievements &amp; Certifications
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAchievementsDraft((prev) => [...prev, ''])}
              leftIcon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              Add Item
            </Button>
          </div>
          {achievementsDraft.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <label htmlFor={`${uid}-ach-${idx}`} className="sr-only">
                Achievement {idx + 1}
              </label>
              <input
                id={`${uid}-ach-${idx}`}
                type="text"
                value={item}
                onChange={(e) => {
                  const val = e.target.value;
                  setAchievementsDraft((prev) =>
                    prev.map((a, i) => (i === idx ? val : a))
                  );
                }}
                placeholder="e.g. AWS Certified Developer — Associate"
                className={`flex-1 ${inputCls}`}
              />
              {achievementsDraft.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove achievement ${idx + 1}`}
                  onClick={() =>
                    setAchievementsDraft((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[#C5221F] dark:hover:text-[#F28B82] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {localError && (
        <p role="alert" className="text-xs font-medium text-[#C5221F] dark:text-[#F28B82]">
          {localError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={handleSave}
          loading={saving}
          leftIcon={<Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
        >
          {saving ? 'Saving...' : 'Save to Resume'}
        </Button>
      </div>
    </div>
  );
}
