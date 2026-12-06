import React, { useEffect, useRef } from 'react';

export interface AntigravityCanvasProps {
  /** Number of floating particles (recommended 50–65). */
  particleCount?: number;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVy: number;
  radius: number;
  depth: number;
  phase: number;
  swaySpeed: number;
  swayAmp: number;
  accentIndex: number; // -1 for neutral ink, 0..3 for accent palette
  ring: boolean;
}

const LIGHT_ACCENTS = [
  'rgba(66, 133, 244, 0.45)', // Google Blue
  'rgba(234, 67, 53, 0.45)',  // Google Red
  'rgba(251, 188, 5, 0.45)',  // Google Yellow
  'rgba(52, 168, 83, 0.45)',  // Google Green
];

const DARK_ACCENTS = [
  'rgba(138, 180, 248, 0.48)', // Soft Cobalt
  'rgba(167, 139, 250, 0.44)', // Soft Iridescent Violet
  'rgba(129, 201, 149, 0.42)', // Soft Mint
  'rgba(96, 165, 250, 0.46)',  // Soft Sky Cobalt
];

const REPEL_RADIUS = 132;
const REPEL_FORCE = 0.65;
const FRICTION = 0.92;

function createParticles(count: number, width: number, height: number): Particle[] {
  const safeW = Math.max(width, 320);
  const safeH = Math.max(height, 320);
  const particles: Particle[] = [];

  for (let i = 0; i < count; i++) {
    const depth = 0.55 + Math.random() * 0.8;
    const isAccent = i % 5 === 0; // ~20% restrained accent dots
    const baseVy = -(0.16 + Math.random() * 0.28) * depth;

    particles.push({
      x: Math.random() * safeW,
      y: Math.random() * safeH,
      vx: (Math.random() - 0.5) * 0.14,
      vy: baseVy,
      baseVy,
      radius: (1.5 + Math.random() * 2.1) * depth,
      depth,
      phase: Math.random() * Math.PI * 2,
      swaySpeed: 0.004 + Math.random() * 0.008,
      swayAmp: 0.12 + Math.random() * 0.2,
      accentIndex: isAccent ? (i / 5) % 4 : -1,
      ring: !isAccent && i % 4 === 1,
    });
  }

  return particles;
}

export function AntigravityCanvas({
  particleCount = 58,
  className = '',
}: AntigravityCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const host = canvas.parentElement ?? canvas;
    let width = host.clientWidth || window.innerWidth;
    let height = host.clientHeight || 540;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isDark = document.documentElement.classList.contains('dark');
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId: number | null = null;
    let time = 0;

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    const particles = createParticles(particleCount, width, height);

    const resize = () => {
      const nextWidth = host.clientWidth || window.innerWidth;
      const nextHeight = host.clientHeight || 540;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Proportionally reposition existing particles on resize
      if (width > 0 && height > 0) {
        const sx = nextWidth / width;
        const sy = nextHeight / height;
        for (let i = 0; i < particles.length; i++) {
          particles[i].x *= sx;
          particles[i].y *= sy;
        }
      }

      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (reducedMotion) {
        drawFrame(false);
      }
    };

    const drawFrame = (stepPhysics: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const neutralColor = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(17, 17, 17, 0.16)';
      const accents = isDark ? DARK_ACCENTS : LIGHT_ACCENTS;
      const margin = 20;

      if (stepPhysics) {
        time += 1;
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (stepPhysics) {
          // Gentle horizontal sinusoidal float + upward anti-gravity drift
          const sway = Math.sin(time * p.swaySpeed + p.phase) * p.swayAmp;
          p.vx = p.vx * FRICTION + sway * 0.04;
          p.vy = p.vy * FRICTION + p.baseVy * (1 - FRICTION);

          // Cursor-reactive radial repulsion
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            const radiusSq = REPEL_RADIUS * REPEL_RADIUS;

            if (distSq > 0.01 && distSq < radiusSq) {
              const dist = Math.sqrt(distSq);
              const strength = (1 - dist / REPEL_RADIUS) * REPEL_FORCE * p.depth;
              p.vx += (dx / dist) * strength;
              p.vy += (dy / dist) * strength;
            }
          }

          p.x += p.vx;
          p.y += p.vy;

          // Seamless edge wrap
          if (p.y < -margin) {
            p.y = height + margin;
            p.x = Math.random() * width;
          } else if (p.y > height + margin) {
            p.y = -margin;
          }

          if (p.x < -margin) {
            p.x = width + margin;
          } else if (p.x > width + margin) {
            p.x = -margin;
          }
        }

        const fill = p.accentIndex >= 0 ? accents[p.accentIndex] : neutralColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);

        if (p.ring) {
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillStyle = fill;
          ctx.fill();
        }
      }
    };

    const tick = () => {
      drawFrame(true);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (reducedMotion) {
        drawFrame(false);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const themeObserver = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains('dark');
      if (nextDark !== isDark) {
        isDark = nextDark;
        if (reducedMotion) {
          drawFrame(false);
        }
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const resizeObserver = new ResizeObserver(() => {
      resize();
    });
    resizeObserver.observe(host);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      startLoop();
    };
    motionQuery.addEventListener?.('change', handleMotionChange);

    host.addEventListener('pointermove', handlePointerMove, { passive: true });
    host.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    resize();
    startLoop();

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      themeObserver.disconnect();
      resizeObserver.disconnect();
      motionQuery.removeEventListener?.('change', handleMotionChange);
      host.removeEventListener('pointermove', handlePointerMove);
      host.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [particleCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="antigravity-canvas"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`.trim()}
    />
  );
}
