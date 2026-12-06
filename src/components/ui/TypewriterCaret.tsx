import React, { useEffect, useState } from 'react';

export interface TypewriterCaretProps {
  text: string;
  /** Characters revealed per second when motion is allowed. */
  speedCharsPerSec?: number;
  /** Optional delay in ms before typing starts. */
  startDelayMs?: number;
  /** Reserve layout for a longer phrase if cycling or swapping text. */
  reserveText?: string;
  /** Optional className applied to the wrapper. */
  className?: string;
  /** Hide the caret after typing completes (defaults to false — keeps signature Antigravity caret visible). */
  hideCaretOnComplete?: boolean;
}

function readReducedMotionPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Pure helper computing the visible character count for an elapsed duration.
 */
export function computeTypedLength(
  totalLength: number,
  elapsedMs: number,
  speedCharsPerSec: number,
  reducedMotion: boolean
): number {
  if (reducedMotion || totalLength <= 0) return Math.max(0, totalLength);
  if (elapsedMs <= 0) return 0;
  const safeSpeed = Math.max(1, speedCharsPerSec);
  return Math.min(totalLength, Math.floor((elapsedMs / 1000) * safeSpeed));
}

export function TypewriterCaret({
  text,
  speedCharsPerSec = 36,
  startDelayMs = 120,
  reserveText,
  className = '',
  hideCaretOnComplete = false,
}: TypewriterCaretProps) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotionPreference);
  const [charCount, setCharCount] = useState<number>(() =>
    readReducedMotionPreference() ? text.length : 0
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    setReducedMotion(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => {
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setCharCount(text.length);
      return;
    }

    setCharCount(0);
    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = now - startTime - startDelayMs;
      const nextCount = computeTypedLength(text.length, elapsed, speedCharsPerSec, false);
      setCharCount((prev) => (prev === nextCount ? prev : nextCount));
      if (nextCount < text.length) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [text, speedCharsPerSec, startDelayMs, reducedMotion]);

  const isComplete = charCount >= text.length;
  const visibleText = reducedMotion ? text : text.slice(0, charCount);
  const ghostText = reserveText && reserveText.length > text.length ? reserveText : text;
  const showCaret = !hideCaretOnComplete || !isComplete;

  return (
    <span className={`relative inline-grid align-baseline ${className}`.trim()}>
      {/* Accessible full string for screen readers without character-by-character stuttering */}
      <span className="sr-only">{text}</span>

      {/* Invisible layout ghost reserves exact wrapped height and width from frame 0 (zero CLS) */}
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 invisible select-none pointer-events-none"
      >
        {ghostText}
        {showCaret && (
          <span className="ml-1 inline-block h-[0.9em] w-[3px] align-[-0.1em]" />
        )}
      </span>

      {/* Live revealed text + signature iridescent Antigravity caret */}
      <span aria-hidden="true" className="col-start-1 row-start-1">
        {visibleText}
        {showCaret && (
          <span
            className={`ml-1 inline-block h-[0.9em] w-[3px] rounded-full align-[-0.1em] ${
              reducedMotion ? 'antigravity-iridescent' : 'antigravity-caret'
            }`}
          />
        )}
      </span>
    </span>
  );
}
