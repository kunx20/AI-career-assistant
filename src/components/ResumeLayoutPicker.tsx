import React from 'react';
import { Check } from 'lucide-react';
import type { ResumeTemplateId } from '../lib/schemas';
import { RESUME_TEMPLATES, type ResumeTemplateSpec } from '../lib/resume-templates';
import { Badge, Card } from './ui';

interface ResumeLayoutPickerProps {
  selectedId: ResumeTemplateId;
  onSelect: (id: ResumeTemplateId) => void;
}

function LayoutThumbnail({ template }: { template: ResumeTemplateSpec }) {
  const isDark = template.headerStyle === 'dark-band';
  const isTinted = template.headerStyle === 'tinted-band';
  const isCentered = template.headerStyle === 'centered';
  const isSplit = template.headerStyle === 'split';
  const isAccentBar = template.headerStyle === 'accent-bar';
  const isCompact = template.density === 'compact';

  return (
    <div
      aria-hidden="true"
      className="relative h-24 w-full overflow-hidden rounded-lg border border-black/10 bg-[#FFFFFF]"
    >
      {isAccentBar && (
        <div className="h-1.5 w-full" style={{ backgroundColor: template.accentHex }} />
      )}

      {/* Miniature Header */}
      <div
        className={`px-2.5 ${isDark || isTinted ? 'py-2' : 'pt-2 pb-1.5'} ${
          isCentered ? 'text-center' : ''
        }`}
        style={isDark || isTinted ? { backgroundColor: template.headerBgHex } : undefined}
      >
        {isSplit ? (
          <div
            className="flex items-start justify-between gap-2 pb-1.5 border-b-2"
            style={{ borderColor: template.accentHex }}
          >
            <div className="space-y-1">
              <div className="h-2 w-12 rounded-xs bg-[#111111]" />
              <div className="h-1 w-9 rounded-xs" style={{ backgroundColor: template.accentHex }} />
            </div>
            <div className="space-y-1 flex flex-col items-end">
              <div className="h-1 w-8 rounded-xs bg-slate-400" />
              <div className="h-1 w-6 rounded-xs bg-slate-300" />
            </div>
          </div>
        ) : (
          <div className={`space-y-1 ${isCentered ? 'flex flex-col items-center' : ''}`}>
            <div
              className="h-2 w-14 rounded-xs"
              style={{
                backgroundColor: isDark
                  ? '#FFFFFF'
                  : isAccentBar
                    ? template.accentHex
                    : template.pdfInkHex,
              }}
            />
            <div
              className="h-1 w-10 rounded-xs"
              style={{
                backgroundColor: isDark
                  ? '#94A3B8'
                  : template.fontTone === 'mono'
                    ? template.accentHex
                    : '#94A3B8',
              }}
            />
          </div>
        )}
      </div>

      {/* Miniature Body Sections */}
      <div className={`px-2.5 ${isCompact ? 'space-y-1 pt-1' : 'space-y-1.5 pt-1.5'}`}>
        <div>
          <div
            className={`h-1 w-8 rounded-xs ${isCentered ? 'mx-auto' : ''}`}
            style={{ backgroundColor: template.accentHex }}
          />
          <div className="mt-0.5 h-px w-full" style={{ backgroundColor: template.ruleHex }} />
          {isCentered && (
            <div
              className="mt-0.5 h-px w-full opacity-60"
              style={{ backgroundColor: template.ruleHex }}
            />
          )}
          <div className="mt-1 space-y-0.5">
            <div className="h-1 w-full rounded-xs bg-slate-200" />
            <div className="h-1 w-4/5 rounded-xs bg-slate-200" />
          </div>
        </div>

        <div>
          <div
            className={`h-1 w-10 rounded-xs ${isCentered ? 'mx-auto' : ''}`}
            style={{ backgroundColor: template.accentHex }}
          />
          <div className="mt-0.5 h-px w-full" style={{ backgroundColor: template.ruleHex }} />
          <div className="mt-1 space-y-0.5">
            <div className="h-1 w-11/12 rounded-xs bg-slate-200" />
            <div className="h-1 w-3/4 rounded-xs bg-slate-200" />
            {isCompact && <div className="h-1 w-5/6 rounded-xs bg-slate-200" />}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResumeLayoutPicker({ selectedId, onSelect }: ResumeLayoutPickerProps) {
  const activeTemplate =
    RESUME_TEMPLATES.find((t) => t.id === selectedId) ?? RESUME_TEMPLATES[0];

  return (
    <Card as="section" variant="default" radius="lg" padding="md" aria-label="Choose Resume Layout">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Choose Resume Layout
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Pick from 10 ATS-safe layouts. Your live preview and exported PDF match your selected style.
          </p>
        </div>
        <Badge variant="neutral" size="md" className="self-start sm:self-auto">
          {activeTemplate.name} · {activeTemplate.bestFor}
        </Badge>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {RESUME_TEMPLATES.map((template, index) => {
          const isSelected = template.id === selectedId;
          return (
            <button
              key={template.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(template.id)}
              className={`group relative flex flex-col rounded-2xl border p-2.5 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] ${
                isSelected
                  ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] ring-1 ring-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/60'
              }`}
            >
              <LayoutThumbnail template={template} />

              <div className="mt-2.5 flex items-start justify-between gap-1">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {String(index + 1).padStart(2, '0')}. {template.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                    {template.tagline}
                  </p>
                </div>
                {isSelected && (
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)]"
                    aria-hidden="true"
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={2.25} />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
