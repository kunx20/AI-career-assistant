import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastRecord extends ToastInput {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  notify: (input: ToastInput) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION_MS = 4500;
const MAX_TOASTS = 4;

const VARIANT_META: Record<
  ToastVariant,
  {
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    iconClass: string;
    label: string;
  }
> = {
  info: {
    Icon: Info,
    iconClass: 'text-[var(--accent-ink)]',
    label: 'Notice',
  },
  success: {
    Icon: CheckCircle2,
    iconClass: 'text-[#137333] dark:text-[#81C995]',
    label: 'Success',
  },
  warning: {
    Icon: AlertTriangle,
    iconClass: 'text-[#B06000] dark:text-[#FDD663]',
    label: 'Warning',
  },
  error: {
    Icon: AlertCircle,
    iconClass: 'text-[#C5221F] dark:text-[#F28B82]',
    label: 'Error',
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (input: ToastInput): string => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const record: ToastRecord = {
        id,
        title: input.title,
        description: input.description,
        variant: input.variant ?? 'info',
        durationMs: input.durationMs ?? DEFAULT_DURATION_MS,
      };

      setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), record]);

      if (record.durationMs && record.durationMs > 0 && typeof window !== 'undefined') {
        const timer = window.setTimeout(() => {
          dismiss(id);
        }, record.durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const success = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'success' }),
    [notify]
  );
  const error = useCallback(
    (title: string, description?: string) =>
      notify({ title, description, variant: 'error', durationMs: 6000 }),
    [notify]
  );
  const warning = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'warning' }),
    [notify]
  );
  const info = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'info' }),
    [notify]
  );

  return (
    <ToastContext.Provider value={{ notify, success, error, warning, info, dismiss }}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
      >
        {toasts.map((item) => {
          const { Icon, iconClass, label } = VARIANT_META[item.variant];
          const isAlert = item.variant === 'error';
          return (
            <div
              key={item.id}
              role={isAlert ? 'alert' : 'status'}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3.5 text-[var(--text-primary)]"
            >
              <Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-[var(--text-primary)]">
                  <span className="sr-only">{label}: </span>
                  {item.title}
                </p>
                {item.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    {item.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
