import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useAccessibleOverlay } from './focus-trap';

export type DrawerSide = 'left' | 'right';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: DrawerSide;
  widthClassName?: string;
  closeOnBackdropClick?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'left',
  widthClassName = 'w-72 max-w-[85vw]',
  closeOnBackdropClick = true,
  footer,
  children,
}: DrawerProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useAccessibleOverlay(open, onClose, panelRef);

  if (!open || typeof document === 'undefined') return null;

  const alignmentClass = side === 'right' ? 'justify-end' : 'justify-start';
  const borderSideClass =
    side === 'right'
      ? 'border-l border-[var(--border-hairline)]'
      : 'border-r border-[var(--border-hairline)]';

  return createPortal(
    <div className={`fixed inset-0 z-50 flex ${alignmentClass}`} role="presentation">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-150 dark:bg-black/75"
        aria-hidden="true"
        onClick={() => {
          if (closeOnBackdropClick) onClose();
        }}
      />

      {/* Drawer Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`relative z-10 flex h-full flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] outline-none ${borderSideClass} ${widthClassName}`.trim()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-base font-bold tracking-[-0.025em] text-[var(--text-primary)] truncate"
            >
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-0.5 text-xs text-[var(--text-muted)]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto">{children}</div>

        {footer && (
          <div className="border-t border-[var(--border-hairline)] px-4 py-4">{footer}</div>
        )}
      </div>
    </div>,
    document.body
  );
}
