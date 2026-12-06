import React from 'react';
import { ArrowLeft, LayoutDashboard, Compass } from 'lucide-react';
import { Button, Card } from './ui';

interface NotFoundViewProps {
  onGoToDashboard: () => void;
  onBackToHome: () => void;
}

export function NotFoundView({ onGoToDashboard, onBackToHome }: NotFoundViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-16 text-[var(--text-primary)]">
      <Card variant="default" radius="lg" padding="lg" className="w-full max-w-md text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
          <Compass className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-medium tracking-wider text-[var(--text-muted)] tabular-nums">
          404
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
          Page not found
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
          The page you are looking for does not exist or may have moved. Jump back to your workspace or return to the home page.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            variant="primary"
            size="md"
            onClick={onGoToDashboard}
            leftIcon={<LayoutDashboard className="h-4 w-4" strokeWidth={1.5} />}
          >
            Go to Dashboard
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={onBackToHome}
            leftIcon={<ArrowLeft className="h-4 w-4" strokeWidth={1.5} />}
          >
            Back to Home
          </Button>
        </div>
      </Card>
    </div>
  );
}
