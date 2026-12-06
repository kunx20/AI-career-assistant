import React, { useRef, useState } from 'react';
import { Upload, FileText, Download, FileSearch, Pencil, Trash2 } from 'lucide-react';
import type { ResumeRecord } from '../types/career';
import { Badge, Button, Card, PageHeader, useToast } from './ui';

interface ResumeUploadViewProps {
  resumes: ResumeRecord[];
  isPreviewMode: boolean;
  onUploadFile: (file: File) => Promise<ResumeRecord>;
  onEditResume: (resume: ResumeRecord) => void;
  onAnalyzeResume: (resumeId: number) => void;
  onDownloadPdf: (resume: ResumeRecord) => Promise<void>;
  onDeleteResume: (resumeId: number) => Promise<void>;
}

export function ResumeUploadView({
  resumes,
  isPreviewMode,
  onUploadFile,
  onEditResume,
  onAnalyzeResume,
  onDownloadPdf,
  onDeleteResume,
}: ResumeUploadViewProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedResume, setUploadedResume] = useState<ResumeRecord | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploadedResume(null);

    if (file.size > 5 * 1024 * 1024) {
      setError('This file is larger than the 5 MB limit. Please upload a smaller PDF or DOCX.');
      return;
    }

    setUploading(true);
    try {
      const parsed = await onUploadFile(file);
      setUploadedResume(parsed);
      toast.success(
        'Resume uploaded',
        `Extracted ${parsed.content.skills.length} skills from "${parsed.title}".`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse the uploaded resume.';
      setError(msg);
      toast.error('Upload failed', msg);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-7 pb-12">
      <PageHeader
        title="Resume Upload & Library"
        subtitle="Upload an existing PDF or DOCX resume (max 5 MB). We extract your text into 7 clean sections and fill any blank profile details automatically."
        actions={
          <Badge variant="neutral" size="md" className="font-mono tabular-nums">
            {resumes.length} / 10 saved
          </Badge>
        }
      />

      {/* Upload Dropzone */}
      <Card
        as="section"
        variant="default"
        radius="lg"
        padding="lg"
        className="border-dashed border-[var(--border-strong)] text-center"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
          <Upload className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
        </div>

        <h2 className="mt-4 font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          Upload PDF or DOCX Resume
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Supports standard text-based PDF and DOCX files up to 5 MB. Scanned image-only PDFs are
          not supported yet.
        </p>

        <input
          ref={inputRef}
          id="resume-file-input"
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
          className="sr-only"
        />

        <div className="mt-5 flex justify-center">
          <Button
            variant="primary"
            size="md"
            loading={uploading}
            onClick={() => inputRef.current?.click()}
            leftIcon={<Upload className="h-4 w-4" strokeWidth={1.5} />}
          >
            {uploading ? 'Extracting & Parsing...' : 'Choose Resume File'}
          </Button>
        </div>

        {isPreviewMode && (
          <p className="mt-3.5 text-xs text-[var(--text-muted)]">
            In Interactive Preview, uploads are simulated in this tab. Sign in with Google anytime
            for live file extraction and cloud saving.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mx-auto mt-4 max-w-lg rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-4 py-2.5 text-sm text-[#C5221F] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
          >
            {error}
          </p>
        )}

        {uploadedResume && (
          <div
            role="status"
            className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#1E8E3E]/25 bg-[#E6F4EA]/60 px-4 py-3.5 text-left dark:border-[#81C995]/25 dark:bg-[#1E8E3E]/10 sm:flex-row sm:items-center"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#137333] dark:text-[#81C995]">
                Parsed &ldquo;{uploadedResume.title}&rdquo; cleanly
              </p>
              <p className="mt-0.5 text-xs text-[#137333]/90 dark:text-[#81C995]/90">
                Extracted {uploadedResume.content.skills.length} skills,{' '}
                {uploadedResume.content.experience.length} roles, and{' '}
                {uploadedResume.content.projects.length} projects.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" onClick={() => onEditResume(uploadedResume)}>
                Review Fields
              </Button>
              <Button variant="primary" size="sm" onClick={() => onAnalyzeResume(uploadedResume.id)}>
                Run Analysis
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Saved Resumes Library */}
      <Card as="section" variant="default" radius="lg" padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Your Saved Resumes
          </h2>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {resumes.length} / 10
          </span>
        </div>

        {resumes.length === 0 ? (
          <div className="p-10 text-center">
            <FileText
              className="mx-auto h-7 w-7 text-[var(--text-muted)]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="mt-2.5 text-sm text-[var(--text-muted)]">
              No saved resumes yet. Upload a PDF/DOCX above or create one in Resume Builder.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {resumes.map((res) => (
              <div
                key={res.id}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {res.title}
                    </p>
                    <Badge variant="neutral" size="sm">
                      {res.source === 'BUILT' ? 'Built' : 'Uploaded'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {res.content.personal.targetRole || 'General Role'} ·{' '}
                    {res.content.skills.length} skills
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onAnalyzeResume(res.id)}
                    leftIcon={<FileSearch className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  >
                    Analyze
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEditResume(res)}
                    leftIcon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void onDownloadPdf(res);
                    }}
                    leftIcon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  >
                    PDF
                  </Button>
                  <button
                    type="button"
                    aria-label={`Delete ${res.title}`}
                    disabled={deletingId === res.id}
                    onClick={async () => {
                      setDeletingId(res.id);
                      try {
                        await onDeleteResume(res.id);
                        toast.info('Resume removed', `Deleted "${res.title}" from your library.`);
                      } finally {
                        setDeletingId(null);
                      }
                    }}
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[#EA4335]/40 hover:text-[#C5221F] dark:hover:text-[#F28B82] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
