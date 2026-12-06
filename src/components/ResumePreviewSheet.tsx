import React from 'react';
import type { ResumeContent } from '../lib/schemas';
import { getResumeTemplate } from '../lib/resume-templates';
import { Badge } from './ui';

interface ResumePreviewSheetProps {
  content: ResumeContent;
}

export function ResumePreviewSheet({ content }: ResumePreviewSheetProps) {
  const template = getResumeTemplate(content.templateId);

  const isDarkBand = template.headerStyle === 'dark-band';
  const isTintedBand = template.headerStyle === 'tinted-band';
  const isCentered = template.headerStyle === 'centered';
  const isSplit = template.headerStyle === 'split';
  const isAccentBar = template.headerStyle === 'accent-bar';

  const fontClass =
    template.fontTone === 'serif'
      ? 'font-serif'
      : template.fontTone === 'mono'
        ? 'font-sans'
        : 'font-sans';

  const headingFontClass =
    template.fontTone === 'serif'
      ? 'font-serif'
      : template.fontTone === 'mono'
        ? 'font-mono'
        : 'font-display';

  const sectionGapClass =
    template.density === 'compact'
      ? 'space-y-3 text-[11px]'
      : template.density === 'airy'
        ? 'space-y-5 text-xs'
        : 'space-y-4 text-xs';

  const contactItems = [
    content.personal.email,
    content.personal.phone,
    content.personal.location,
    content.personal.linkedin,
    content.personal.github,
  ]
    .map((v) => v.trim())
    .filter(Boolean);

  const sectionHeader = (label: string) => (
    <div className="mb-1.5">
      <p
        className={`${headingFontClass} text-[11px] font-bold tracking-wider uppercase ${
          isCentered ? 'text-center' : ''
        }`}
        style={{ color: template.accentHex }}
      >
        {label}
      </p>
      <div
        className="mt-1 w-full"
        style={{
          height: template.id === 'split-header-bold' ? '1.5px' : '1px',
          backgroundColor: template.ruleHex,
        }}
      />
      {isCentered && (
        <div
          className="mt-0.5 w-full opacity-60"
          style={{ height: '1px', backgroundColor: template.ruleHex }}
        />
      )}
    </div>
  );

  return (
    <div
      data-testid="resume-preview-mat"
      className="sticky top-24 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 sm:p-5 dark:border-transparent dark:bg-[#161922] dark:p-6 dark:rounded-[24px] dark:ring-1 dark:ring-white/10"
    >
      {/* Top Preview Meta Bar */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="text-xs font-medium text-[var(--text-muted)]">
          Live Preview ·{' '}
          <span className="font-semibold text-[var(--text-primary)]">{template.name}</span>
        </span>
        <Badge variant="neutral" size="sm" className="font-mono tabular-nums">
          {content.skills.length} skills · ATS Ready
        </Badge>
      </div>

      {/* Rendered Resume Document Sheet (faithful white paper framed inside drafting mat) */}
      <div
        data-testid="resume-preview-sheet"
        data-template-id={template.id}
        className={`${fontClass} overflow-hidden rounded-xl border border-black/10 bg-[#FFFFFF] text-slate-900 shadow-sm dark:border-white/10 dark:shadow-lg dark:shadow-black/40`}
      >
        {isAccentBar && (
          <div className="h-2 w-full" style={{ backgroundColor: template.accentHex }} />
        )}

        {/* Header Zone */}
        <div
          className={`px-6 ${
            isDarkBand || isTintedBand ? 'py-5' : 'pt-6 pb-4'
          } ${isCentered ? 'text-center' : ''}`}
          style={
            isDarkBand || isTintedBand
              ? { backgroundColor: template.headerBgHex }
              : undefined
          }
        >
          {isSplit ? (
            <div
              className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-end sm:justify-between"
              style={{ borderBottom: `2px solid ${template.accentHex}` }}
            >
              <div className="min-w-0">
                <h3
                  className={`${headingFontClass} text-xl font-bold tracking-tight whitespace-nowrap truncate text-slate-900`}
                >
                  {content.personal.fullName.trim() || 'Your Full Name'}
                </h3>
                {content.personal.targetRole.trim() && (
                  <p className="text-xs font-semibold" style={{ color: template.accentHex }}>
                    {content.personal.targetRole.trim()}
                  </p>
                )}
              </div>
              <div className="text-[11px] leading-snug text-slate-600 sm:text-right">
                {contactItems.length > 0 ? (
                  contactItems.slice(0, 3).map((item, i) => (
                    <p key={i} className="truncate">
                      {item}
                    </p>
                  ))
                ) : (
                  <p>email@example.com</p>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h3
                className={`${headingFontClass} text-xl font-bold tracking-tight whitespace-nowrap truncate`}
                style={{
                  color: isDarkBand
                    ? '#FFFFFF'
                    : isAccentBar
                      ? template.accentHex
                      : template.pdfInkHex,
                }}
              >
                {content.personal.fullName.trim() || 'Your Full Name'}
              </h3>
              {content.personal.targetRole.trim() && (
                <p
                  className="mt-0.5 text-xs font-medium"
                  style={{
                    color: isDarkBand
                      ? '#CBD5E1'
                      : isTintedBand
                        ? template.accentHex
                        : '#475569',
                  }}
                >
                  {content.personal.targetRole.trim()}
                </p>
              )}
              <p
                className={`mt-1.5 text-[11px] leading-relaxed ${
                  template.fontTone === 'mono' ? 'font-mono' : ''
                }`}
                style={{ color: isDarkBand ? '#E2E8F0' : '#64748B' }}
              >
                {contactItems.slice(0, 3).join(' · ') || 'email@example.com · City'}
              </p>
            </div>
          )}
        </div>

        {/* Body Sections */}
        <div className={`px-6 pb-6 pt-3 ${sectionGapClass}`}>
          {content.summary.trim() && (
            <div>
              {sectionHeader('Professional Summary')}
              <p className="leading-relaxed text-slate-700">{content.summary.trim()}</p>
            </div>
          )}

          {content.skills.length > 0 && (
            <div>
              {sectionHeader('Skills')}
              <p
                className={`leading-relaxed text-slate-700 ${
                  template.fontTone === 'mono' ? 'font-mono text-[11px]' : ''
                }`}
              >
                {content.skills.join(template.fontTone === 'mono' ? ' / ' : ' · ')}
              </p>
            </div>
          )}

          {content.experience.some((e) => e.company.trim() || e.role.trim()) && (
            <div>
              {sectionHeader('Experience')}
              <div className={template.density === 'compact' ? 'space-y-2' : 'space-y-3'}>
                {content.experience
                  .filter((e) => e.company.trim() || e.role.trim())
                  .map((exp, i) => (
                    <div key={i}>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-semibold text-slate-900">
                          {exp.role || 'Role'} — {exp.company || 'Company'}
                        </p>
                        <span
                          className={`shrink-0 text-[11px] text-slate-500 ${
                            template.fontTone === 'mono' ? 'font-mono' : ''
                          }`}
                        >
                          {exp.duration}
                        </span>
                      </div>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-700">
                        {exp.bullets
                          .filter((b) => b.trim())
                          .map((b, bi) => (
                            <li key={bi}>{b}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {content.projects.some((p) => p.name.trim()) && (
            <div>
              {sectionHeader('Projects')}
              <div className="space-y-2">
                {content.projects
                  .filter((p) => p.name.trim())
                  .map((proj, i) => (
                    <div key={i}>
                      <p className="font-semibold text-slate-900">
                        {proj.name}
                        {proj.techStack ? (
                          <span className="font-normal text-slate-500"> ({proj.techStack})</span>
                        ) : null}
                      </p>
                      {proj.description && (
                        <p className="mt-0.5 text-slate-700">{proj.description}</p>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {content.education.some((ed) => ed.institution.trim() || ed.degree.trim()) && (
            <div>
              {sectionHeader('Education')}
              <div className="space-y-1">
                {content.education
                  .filter((ed) => ed.institution.trim() || ed.degree.trim())
                  .map((ed, i) => (
                    <p key={i} className="text-slate-700">
                      <span className="font-semibold text-slate-900">{ed.degree}</span> —{' '}
                      {ed.institution} {ed.year ? `(${ed.year})` : ''}
                    </p>
                  ))}
              </div>
            </div>
          )}

          {content.achievements.some((a) => a.trim()) && (
            <div>
              {sectionHeader('Achievements & Certifications')}
              <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                {content.achievements
                  .filter((a) => a.trim())
                  .map((ach, i) => (
                    <li key={i}>{ach}</li>
                  ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
