import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'workspace';
  resetKey?: string;
  onReturnToDashboard?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught render error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  private handleReloadView = () => {
    if (this.props.scope === 'app') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: null });
  };

  private handleReturnToDashboard = () => {
    this.setState({ hasError: false, errorMessage: null });
    if (this.props.onReturnToDashboard) {
      this.props.onReturnToDashboard();
    } else {
      window.location.assign('/dashboard');
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isFullScreen = this.props.scope === 'app';

    return (
      <div
        role="alert"
        className={
          isFullScreen
            ? 'flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--text-primary)]'
            : 'flex min-h-[360px] items-center justify-center py-12'
        }
      >
        <Card variant="default" radius="lg" padding="lg" className="w-full max-w-md text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[#B06000] dark:text-[#FDD663]">
            <AlertTriangle className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Something went wrong. Please try again.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            We encountered an unexpected problem rendering this view. Your saved work remains safe.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              onClick={this.handleReloadView}
              leftIcon={<RotateCcw className="h-4 w-4" strokeWidth={1.5} />}
            >
              Reload View
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={this.handleReturnToDashboard}
              leftIcon={<Home className="h-4 w-4" strokeWidth={1.5} />}
            >
              Return to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}
