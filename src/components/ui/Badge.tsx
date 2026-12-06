import React from 'react';

export type BadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'focal';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral:
    'bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-hairline)]',
  accent:
    'bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-transparent',
  success:
    'bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/15 dark:text-[#81C995] border border-transparent',
  warning:
    'bg-[#FEF7E0] text-[#B06000] dark:bg-[#FBBC05]/15 dark:text-[#FDD663] border border-transparent',
  danger:
    'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#EA4335]/15 dark:text-[#F28B82] border border-transparent',
  focal:
    'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)] border border-transparent',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2.5 py-0.5 text-xs gap-1',
  md: 'px-3 py-1 text-xs font-medium gap-1.5',
};

export function Badge({
  variant = 'neutral',
  size = 'sm',
  icon,
  className = '',
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full font-medium whitespace-nowrap tabular-nums ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {icon && (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
