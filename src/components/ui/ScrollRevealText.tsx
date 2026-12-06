import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface ScrollRevealTextProps {
  text: string;
  as?: 'p' | 'h2' | 'div';
  className?: string;
}

const BASELINE_OPACITY = 0.25;

export function ScrollRevealText({
  text,
  as: Component = 'p',
  className = '',
}: ScrollRevealTextProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);
  const [progress, setProgress] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = (matches: boolean) => {
      setReducedMotion(matches);
      if (matches) {
        setProgress(1);
      }
    };
    syncMotion(motionQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => syncMotion(e.matches);
    motionQuery.addEventListener?.('change', handleMotionChange);

    if (motionQuery.matches) {
      return () => {
        motionQuery.removeEventListener?.('change', handleMotionChange);
      };
    }

    let rafId: number | null = null;
    let isIntersecting = false;

    const computeScrollProgress = () => {
      const el = containerRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      // Start illuminating as the block enters the lower viewport; finish cleanly in upper-middle viewport
      const startLine = vh * 0.9;
      const endLine = vh * 0.28;
      const span = Math.max(1, startLine - endLine);
      const raw = (startLine - rect.top) / span;
      const clamped = Math.max(0, Math.min(1, raw));

      // IntersectionObserver fallback ensures visible text reaches at least partial reveal
      const next = isIntersecting ? Math.max(0.22, clamped) : clamped;
      setProgress((prev) => (Math.abs(prev - next) > 0.01 ? next : prev));
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        computeScrollProgress();
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isIntersecting = entry.isIntersecting;
        scheduleUpdate();
      },
      { threshold: [0, 0.15, 0.4, 0.75, 1] }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    computeScrollProgress();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      observer.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      motionQuery.removeEventListener?.('change', handleMotionChange);
    };
  }, []);

  const total = Math.max(1, words.length);

  return (
    <Component
      ref={containerRef as React.RefObject<never>}
      data-scroll-reveal="true"
      data-reveal-progress={progress.toFixed(2)}
      className={className}
    >
      {words.map((word, idx) => {
        let opacity = 1;
        if (!reducedMotion) {
          const wordStart = (idx / total) * 0.82;
          const wordEnd = wordStart + 0.18;
          const local = Math.max(0, Math.min(1, (progress - wordStart) / (wordEnd - wordStart)));
          opacity = BASELINE_OPACITY + local * (1 - BASELINE_OPACITY);
        }

        return (
          <React.Fragment key={`${word}-${idx}`}>
            <span
              className="inline-block transition-opacity duration-200 ease-out"
              style={{ opacity: Number(opacity.toFixed(3)) }}
            >
              {word}
            </span>
            {idx < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        );
      })}
    </Component>
  );
}
