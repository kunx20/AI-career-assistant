import React from 'react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-4 pb-6 border-b border-[var(--border-hairline)] sm:flex-row sm:items-end sm:justify-between ${className}`.trim()}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 text-xs font-medium text-[var(--text-muted)]">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl sm:text-[2rem] font-bold tracking-[-0.03em] leading-[1.1] text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-2xl text-sm sm:text-[15px] leading-relaxed text-[var(--text-muted)]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
