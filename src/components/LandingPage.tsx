import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  FileCheck2,
  FileText,
  Map,
  RefreshCw,
  Sparkles,
  Target,
  Terminal,
  X,
} from 'lucide-react';
import { computeHeadroomVisibility } from '../lib/headroom';
import { ThemeToggle } from './ThemeToggle';
import { Badge, Button, Card, TypewriterCaret } from './ui';
import { AntigravityCanvas } from './ui/AntigravityCanvas';
import { ScrollRevealText } from './ui/ScrollRevealText';

interface LandingPageProps {
  onSignIn: () => Promise<boolean>;
  onEnterPreview: () => void;
  authError: string | null;
  onClearAuthError?: () => void;
}

const FLOATING_WAVE_ITEMS = [
  { label: 'Resume Studio', Icon: FileText, offsetClass: 'md:translate-y-0', delay: '0s' },
  { label: 'ATS Check', Icon: FileCheck2, offsetClass: 'md:translate-y-4', delay: '0.35s' },
  { label: 'Skill Gap', Icon: Target, offsetClass: 'md:translate-y-7', delay: '0.7s' },
  { label: 'Roadmap', Icon: Map, offsetClass: 'md:translate-y-4', delay: '1.05s' },
  { label: 'AI Guide', Icon: Sparkles, offsetClass: 'md:translate-y-0', delay: '1.4s' },
  { label: 'Role Tracks', Icon: Compass, offsetClass: 'md:translate-y-4', delay: '1.75s' },
  { label: 'Hiring Matches', Icon: Briefcase, offsetClass: 'md:translate-y-2', delay: '2.1s' },
] as const;

const COMMAND_PREVIEWS = [
  {
    id: 'ats',
    prompt: 'Review my Full-Stack resume against product engineering roles in Bengaluru',
    pills: ['ATS Score: 92/100', 'Matched Skills: 8/10', 'Next Step: System Design'],
    summary:
      'Strong TypeScript, React, and Node.js delivery metrics. Adding Docker and Redis caching to your Skills section lifts shortlist readiness immediately.',
    highlight: 'Top matched employers: Atlassian (90%) · Vercel (89%) · Razorpay (87%)',
  },
  {
    id: 'roadmap',
    prompt: 'Build my 4-week study plan to close backend scaling gaps',
    pills: ['Track: Full-Stack', 'Progress: 33% Done', 'Next Step: Redis Caching'],
    summary:
      'Phase 1 query indexing and automated testing are complete. Focus this week on multi-stage Docker builds and API rate limiting.',
    highlight: '2 milestones completed · 1 in progress · 3 queued across Phase 2 & 3',
  },
  {
    id: 'companies',
    prompt: 'Shortlist verified companies matching my current skills and target role',
    pills: ['Verified Directory: 24+', 'Top Match: 90%', 'Next Step: Apply Direct'],
    summary:
      'Ranked directly from our verified hiring directory using role alignment and skill overlap — with official careers page links and zero guesswork.',
    highlight: 'Matched skills highlighted per company card with custom target tracking',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Build or upload one clean resume',
    summary:
      'Create an ATS-friendly single-column resume from scratch with gentle wording polish, or upload your existing PDF or DOCX. Either way, your profile fills in automatically.',
    detail: 'Clean PDF export · Instant formatting · Strictly based on your real work',
  },
  {
    num: '02',
    title: 'Instant ATS score and section fixes',
    summary:
      'See a clear score breakdown with missing role keywords, sections that need attention, and practical before-and-after rewrites you can apply directly to your resume.',
    detail: 'Consistent scoring · Job description matching · One-click resume edits',
  },
  {
    num: '03',
    title: 'Role skill gaps and tracked roadmap',
    summary:
      'Compare your current skills with your target role—technical or non-technical—and follow a phase-wise learning roadmap that updates your progress as you complete each step.',
    detail: '6 curated career tracks · Clear weekly milestones · Live progress tracking',
  },
  {
    num: '04',
    title: 'Personal AI guide and verified companies',
    summary:
      'Ask our AI Career Guide for practical next steps based on your profile and latest resume check, then explore matching employers from our verified hiring directory.',
    detail: 'Tailored everyday guidance · Direct official career pages · Zero guesswork',
  },
] as const;

export function LandingPage({
  onSignIn,
  onEnterPreview,
  authError,
  onClearAuthError,
}: LandingPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const [navVisible, setNavVisible] = useState(true);
  const [activeCommandIdx, setActiveCommandIdx] = useState(0);

  const lastScrollYRef = useRef(0);
  const navVisibleRef = useRef(true);
  const spotlightCardRef = useRef<HTMLDivElement | null>(null);

  const handleSpotlightMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const el = spotlightCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.round(event.clientX - rect.left);
    const y = Math.round(event.clientY - rect.top);
    el.style.setProperty('--mouse-x', `${x}px`);
    el.style.setProperty('--mouse-y', `${y}px`);
  };

  const handleSpotlightLeave = () => {
    const el = spotlightCardRef.current;
    if (!el) return;
    el.style.setProperty('--mouse-x', '50%');
    el.style.setProperty('--mouse-y', '35%');
  };

  const activeCommand = COMMAND_PREVIEWS[activeCommandIdx];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = window.scrollY;
    let rafPending = false;

    const handleScroll = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        const result = computeHeadroomVisibility(
          lastScrollYRef.current,
          window.scrollY,
          navVisibleRef.current
        );
        lastScrollYRef.current = result.nextLastScrollY;
        if (result.visible !== navVisibleRef.current) {
          navVisibleRef.current = result.visible;
          setNavVisible(result.visible);
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-150">
      {/* Smart Sticky (Headroom) Navbar */}
      <header
        data-headroom-visible={navVisible ? 'true' : 'false'}
        className={`fixed inset-x-0 top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-md transition-transform duration-200 will-change-transform ${
          navVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2 font-display text-[15px] sm:text-lg font-bold tracking-[-0.03em] text-[var(--text-primary)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] rounded-md"
          >
            <span
              className="antigravity-iridescent inline-block h-4 w-[3px] rounded-full shrink-0"
              aria-hidden="true"
            />
            <span>AI Career Assistant</span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[var(--text-muted)]"
          >
            <a
              href="#workflow"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#resume-tools"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Resume Studio
            </a>
            <a
              href="#roadmap-section"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Roadmap
            </a>
            <a
              href="#companies-section"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Hiring Directory
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <ThemeToggle variant="icon" />
            <span className="hidden sm:inline-flex">
              <Button variant="outline" size="sm" onClick={onEnterPreview}>
                Try Preview
              </Button>
            </span>
            <Button
              variant="primary"
              size="sm"
              loading={signingIn}
              onClick={handleGoogleSignIn}
            >
              <span className="sm:hidden">{signingIn ? 'Signing in...' : 'Sign in'}</span>
              <span className="hidden sm:inline">
                {signingIn ? 'Signing in...' : 'Sign in with Google'}
              </span>
            </Button>
          </div>
        </div>
      </header>

      <main id="top" className="pt-20 sm:pt-24">
        {/* Dismissible Announcement Pill */}
        {announcementVisible && (
          <div className="mx-auto flex max-w-6xl justify-center px-4 pt-3 sm:px-6">
            <div className="inline-flex max-w-full items-center gap-2 sm:gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] py-1.5 pl-2 pr-2 text-xs sm:text-sm text-[var(--text-primary)]">
              <Badge variant="focal" size="sm">
                NEW
              </Badge>
              <span className="truncate font-medium">
                ATS Resume Builder &amp; 6-Track Career Roadmap now live
              </span>
              <button
                type="button"
                onClick={onEnterPreview}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
              >
                <span>Explore</span>
                <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                onClick={() => setAnnouncementVisible(false)}
                aria-label="Dismiss announcement"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Centered Editorial Hero with 60fps Cursor-Reactive Particle Field */}
        <section className="relative overflow-hidden pt-12 pb-16 sm:pt-16 lg:pt-20 lg:pb-24">
          <AntigravityCanvas particleCount={58} />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-4xl text-center">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text-muted)]">
                <span
                  className="antigravity-iridescent inline-block h-3.5 w-[2.5px] rounded-full"
                  aria-hidden="true"
                />
                <span>Cloud-synced career workspace</span>
              </div>

              <h1 className="mt-5 font-display text-[clamp(2.25rem,5vw,4.15rem)] font-bold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)]">
                <TypewriterCaret text="Build an ATS resume, close skill gaps, and land your next role." />
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg leading-relaxed text-[var(--text-muted)]">
                One calm, connected workspace for your resume, instant ATS checks, role-wise learning
                roadmaps, AI Career Guide, and verified hiring companies.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  loading={signingIn}
                  onClick={handleGoogleSignIn}
                  rightIcon={<ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
                >
                  {signingIn ? 'Connecting...' : 'Sign in with Google'}
                </Button>
                <Button variant="outline" size="lg" onClick={onEnterPreview}>
                  Try Preview
                </Button>
              </div>

              <p className="mt-4 text-xs text-[var(--text-muted)]">
                Sign in with Google anytime to save your progress · Explore full preview without an account
              </p>

              {authError && (
                <div
                  role="alert"
                  className="mx-auto mt-6 max-w-xl rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-5 py-4 text-left text-sm text-[#8C1D18] dark:border-[#F28B82]/25 dark:bg-[#EA4335]/10 dark:text-[#F28B82]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="leading-relaxed">{authError}</p>
                    {onClearAuthError && (
                      <button
                        type="button"
                        onClick={onClearAuthError}
                        aria-label="Dismiss sign-in message"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={signingIn}
                      onClick={handleGoogleSignIn}
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />}
                    >
                      Try Again
                    </Button>
                    <Button variant="secondary" size="sm" onClick={onEnterPreview}>
                      Continue with Preview
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive #000000 Cursor-Spotlight Showcase Card */}
            <div className="mt-14 sm:mt-16">
              <div
                ref={spotlightCardRef}
                data-testid="spotlight-showcase-card"
                onMouseMove={handleSpotlightMove}
                onMouseLeave={handleSpotlightLeave}
                style={
                  {
                    '--mouse-x': '50%',
                    '--mouse-y': '35%',
                  } as React.CSSProperties
                }
                className="group relative mx-auto max-w-5xl overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#000000] p-6 sm:p-8 lg:p-10 text-white"
              >
                {/* Cursor-Tracking Cobalt-Indigo Radial Spotlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                  style={{
                    background:
                      'radial-gradient(500px circle at var(--mouse-x) var(--mouse-y), rgba(66, 133, 244, 0.16), transparent 60%)',
                  }}
                />

                <div className="relative z-10 space-y-6">
                  {/* Top Command Header & Interactive Mode Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-white/65">
                      <Terminal className="h-3.5 w-3.5 text-[#8AB4F8]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Live Career Command Preview</span>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Preview workspace commands"
                      className="inline-flex flex-wrap items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.04] p-1"
                    >
                      {COMMAND_PREVIEWS.map((item, idx) => {
                        const selected = idx === activeCommandIdx;
                        const tabLabel =
                          item.id === 'ats'
                            ? 'ATS Check'
                            : item.id === 'roadmap'
                              ? 'Roadmap'
                              : 'Hiring Matches';
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setActiveCommandIdx(idx)}
                            className={`min-h-[30px] rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                              selected
                                ? 'bg-white text-[#000000]'
                                : 'text-white/65 hover:text-white'
                            }`}
                          >
                            {tabLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Animated Command Prompt Pill */}
                  <div className="flex items-center gap-3 rounded-2xl border border-white/[0.12] bg-white/[0.05] px-4 py-3.5 sm:px-5">
                    <span
                      className="antigravity-iridescent inline-block h-4 w-[3px] shrink-0 rounded-full"
                      aria-hidden="true"
                    />
                    <p className="min-w-0 flex-1 text-sm sm:text-[15px] font-medium text-white/95">
                      {activeCommand.prompt}
                    </p>
                    <span
                      className="hidden sm:inline-flex shrink-0 items-center rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 font-mono text-[11px] text-white/70"
                      aria-hidden="true"
                    >
                      Live Sync
                    </span>
                  </div>

                  {/* 3 Crisp Career Telemetry Pills */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeCommand.pills.map((pill, idx) => (
                      <span
                        key={pill}
                        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-xs font-medium tabular-nums ${
                          idx === 0
                            ? 'border-[#34A853]/35 bg-[#34A853]/15 text-[#81C995]'
                            : idx === 1
                              ? 'border-[#4285F4]/35 bg-[#4285F4]/15 text-[#8AB4F8]'
                              : 'border-white/15 bg-white/[0.06] text-white/90'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            idx === 0
                              ? 'bg-[#81C995]'
                              : idx === 1
                                ? 'bg-[#8AB4F8]'
                                : 'bg-white/75'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{pill}</span>
                      </span>
                    ))}
                  </div>

                  {/* Concise Workspace Output Preview */}
                  <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 sm:p-5">
                    <p className="text-sm leading-relaxed text-white/85">{activeCommand.summary}</p>
                    <p className="mt-2.5 font-mono text-xs text-white/55">{activeCommand.highlight}</p>
                  </div>

                  {/* Footer CTA Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.1] pt-5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/60">
                      <span className="font-medium text-white/90">One connected workspace</span>
                      <span aria-hidden="true">·</span>
                      <span>Single-column ATS PDF export</span>
                      <span aria-hidden="true">·</span>
                      <span>Verified hiring directory</span>
                    </div>

                    <button
                      type="button"
                      onClick={onEnterPreview}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-medium text-[#000000] transition-colors hover:bg-[#E5E7EB] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <span>Launch Interactive Preview</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 7-Icon Sine-Wave Floating Strip */}
            <div className="mx-auto mt-16 max-w-5xl pb-8 sm:mt-20">
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-7 md:gap-3">
                {FLOATING_WAVE_ITEMS.map(({ label, Icon, offsetClass, delay }) => (
                  <div
                    key={label}
                    className={`flex min-w-0 flex-col items-center text-center ${offsetClass}`}
                  >
                    <div
                      className="antigravity-float flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-transform duration-200 hover:-translate-y-2"
                      style={{ animationDelay: delay }}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                    <span className="mt-2.5 max-w-full truncate text-xs font-medium text-[var(--text-muted)]">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Scroll-Illuminated Editorial Statement */}
        <section className="border-t border-[var(--border-hairline)] py-20 sm:py-28">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Why one connected workspace matters
            </p>
            <ScrollRevealText
              as="p"
              text="Job preparation should feel calm and clear, not scattered across five disconnected tabs. Build one honest ATS resume, spot the exact skills holding you back, follow a steady weekly roadmap, and apply to verified companies with confidence."
              className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.22] text-[var(--text-primary)]"
            />
          </div>
        </section>

        {/* Workflow Section — Two-Tone Editorial Heading + 2-Column Grid */}
        <section
          id="workflow"
          className="border-t border-[var(--border-hairline)] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-3xl">
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]">
                Four connected steps.
              </h2>
              <p className="mt-1 font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[var(--text-muted)]">
                One living career profile that stays in sync.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              {WORKFLOW_STEPS.map((step) => (
                <Card
                  key={step.num}
                  variant="default"
                  radius="lg"
                  padding="lg"
                  className="flex min-w-0 flex-col justify-between"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                      {step.num}.
                    </span>
                    <h3 className="mt-3 font-display text-xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                      {step.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
                      {step.summary}
                    </p>
                  </div>
                  <p className="mt-6 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-muted)]">
                    {step.detail}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities Section — Two-Tone Editorial Heading + Asymmetric 2-Column Showcase */}
        <section
          id="resume-tools"
          className="border-t border-[var(--border-hairline)] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-3xl">
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]">
                Built for steady progress.
              </h2>
              <p className="mt-1 font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-[var(--text-muted)]">
                Everything from your first resume draft to verified employers.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card
                variant="aura"
                radius="lg"
                padding="lg"
                className="min-w-0 lg:col-span-7 flex flex-col justify-between"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    <FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                    Resume Studio, Upload &amp; Instant ATS Check
                  </h3>
                  <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--text-muted)]">
                    Draft each section cleanly or upload your existing PDF or DOCX. Refine bullet
                    wording strictly from your own experience, export a crisp single-column ATS PDF,
                    and apply suggested fixes directly back to your resume.
                  </p>
                </div>
                <ul className="mt-6 space-y-2.5 border-t border-[var(--border-hairline)] pt-5 text-sm text-[var(--text-primary)]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#137333] dark:text-[#81C995]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Clean single-column formatting built for ATS screening</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#137333] dark:text-[#81C995]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Paste any job description to check missing role keywords immediately</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#137333] dark:text-[#81C995]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Track every ATS score update over time on one shared trend chart</span>
                  </li>
                </ul>
              </Card>

              <Card
                id="roadmap-section"
                variant="default"
                radius="lg"
                padding="lg"
                className="min-w-0 lg:col-span-5 flex flex-col justify-between"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                    <Map className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                    Skill Gap &amp; 6-Track Roadmap
                  </h3>
                  <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--text-muted)]">
                    Choose your target role to clearly separate existing strengths from missing
                    skills, then check off practical milestones phase by phase as you prepare.
                  </p>
                </div>
                <div className="mt-8 border-t border-[var(--border-hairline)] pt-5">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Clear progress calculation
                  </p>
                  <p className="mt-1.5 font-mono text-sm font-medium text-[var(--text-primary)] tabular-nums">
                    Completed steps / Total steps × 100
                  </p>
                </div>
              </Card>

              <Card
                variant="default"
                radius="lg"
                padding="lg"
                className="min-w-0 lg:col-span-5 flex flex-col justify-between"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                    <Target className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                    Practical AI Career Guide
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
                    Ask what to focus on next, how to tighten a project point, or how to plan a
                    7-day study sprint. Every reply reads your live profile, ATS report, and roadmap
                    in clear everyday language.
                  </p>
                </div>
                <p className="mt-6 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-muted)]">
                  Context-aware guidance · Readable structured advice
                </p>
              </Card>

              <Card
                id="companies-section"
                variant="focal"
                radius="lg"
                padding="lg"
                className="min-w-0 lg:col-span-7 flex flex-col justify-between"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white">
                    <Briefcase className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold tracking-[-0.025em] text-white">
                    Matched against our verified hiring directory
                  </h3>
                  <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-white/75">
                    Browse real employers by industry and location, or generate personalised company
                    recommendations with direct links to official career pages—and save your own
                    target companies alongside them.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onEnterPreview}
                    className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-medium text-[#090A0D] hover:bg-[#E5E7EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <span>Explore Interactive Preview</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <span className="text-xs text-white/60">No sign-up needed to explore</span>
                </div>
              </Card>
            </div>

            {/* Proof Strip */}
            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-[var(--border-hairline)] pt-10 md:grid-cols-4">
              <div className="min-w-0">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  7
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">Structured resume sections</p>
              </div>
              <div className="min-w-0">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  6
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">Curated career tracks</p>
              </div>
              <div className="min-w-0">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  24+
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">Verified hiring career pages</p>
              </div>
              <div className="min-w-0">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  1
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">Cloud-synced career profile</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean 2-Column Footer + Giant Antigravity Wordmark */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
        <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-6">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
            <div className="min-w-0 max-w-md">
              <p className="font-display text-base font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                AI Career Assistant
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                Cloud-synced career workspace for ATS resumes, role skill plans, learning roadmaps,
                and verified hiring matches. Sign in with Google anytime to save your progress.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-[var(--text-primary)]">Workspace</p>
                <ul className="mt-3 space-y-2.5 text-[var(--text-muted)]">
                  <li>
                    <a href="#workflow" className="hover:text-[var(--text-primary)] transition-colors">
                      How it works
                    </a>
                  </li>
                  <li>
                    <a href="#resume-tools" className="hover:text-[var(--text-primary)] transition-colors">
                      Resume Studio
                    </a>
                  </li>
                  <li>
                    <a href="#roadmap-section" className="hover:text-[var(--text-primary)] transition-colors">
                      Career Roadmap
                    </a>
                  </li>
                  <li>
                    <a href="#companies-section" className="hover:text-[var(--text-primary)] transition-colors">
                      Hiring Directory
                    </a>
                  </li>
                </ul>
              </div>

              <div className="min-w-0">
                <p className="font-medium text-[var(--text-primary)]">Get Started</p>
                <ul className="mt-3 space-y-2.5 text-[var(--text-muted)]">
                  <li>
                    <button
                      type="button"
                      onClick={onEnterPreview}
                      className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Try Interactive Preview
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Sign in with Google
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Giant Editorial Brand Wordmark with Playfully Tilted Final Letter */}
          <div
            aria-hidden="true"
            className="mt-14 overflow-hidden border-t border-[var(--border-hairline)] pt-8 select-none"
          >
            <p className="font-display text-[clamp(2.2rem,8.4vw,7rem)] font-bold tracking-[-0.045em] leading-[0.95] text-[var(--text-primary)]/90 whitespace-nowrap">
              AI Career Assistan
              <span className="inline-block origin-bottom-left rotate-[9deg]">t</span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
