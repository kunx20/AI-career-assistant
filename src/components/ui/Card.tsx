import React from 'react';

export type CardVariant = 'default' | 'subtle' | 'focal' | 'aura';
export type CardRadius = 'sm' | 'md' | 'lg';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'aside';
  variant?: CardVariant;
  radius?: CardRadius;
  padding?: CardPadding;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]',
  subtle: 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]',
  focal: 'antigravity-focal-surface border border-white/10',
  aura: 'antigravity-aura-surface text-[var(--text-primary)] border border-[var(--border-hairline)]',
};

const RADIUS_CLASSES: Record<CardRadius, string> = {
  sm: 'rounded-xl',
  md: 'rounded-2xl',
  lg: 'rounded-[24px]',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  sm: 'p-4 sm:p-5',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function Card({
  as: Component = 'div',
  variant = 'default',
  radius = 'lg',
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <Component
      className={`${VARIANT_CLASSES[variant]} ${RADIUS_CLASSES[radius]} ${PADDING_CLASSES[padding]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Component>
  );
}

export function CardHeader({
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={`font-display text-lg font-semibold tracking-[-0.025em] leading-snug text-current ${className}`.trim()}
      {...rest}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-sm leading-relaxed text-[var(--text-muted)] ${className}`.trim()} {...rest}>
      {children}
    </p>
  );
}

export function CardContent({
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`mt-4 ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4 ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
