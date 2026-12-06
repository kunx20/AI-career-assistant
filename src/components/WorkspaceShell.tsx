import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  User,
  FilePenLine,
  Upload,
  FileSearch,
  Target,
  Map,
  MessageSquare,
  Briefcase,
  Building2,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { WorkspaceRoute } from '../types/career';
import {
  ROUTE_META,
  WORKSPACE_ROUTE_LIST,
  getRouteMetaByPath,
  type NavGroupId,
} from '../lib/route-meta';
import type { WorkspaceAvailability } from '../lib/workspace-access';
import { ThemeToggle } from './ThemeToggle';
import { Button, Drawer, ErrorBoundary } from './ui';

interface WorkspaceShellProps {
  onNavigate: (route: WorkspaceRoute) => void;
  userLabel: string;
  isPreviewMode: boolean;
  onSignInGoogle: () => Promise<boolean>;
  onLogout: () => Promise<void>;
  welcomeMessage: string | null;
  onClearWelcome: () => void;
  workspaceStatus: WorkspaceAvailability;
  workspaceError: string | null;
  onRetryWorkspace: () => void;
}

const ROUTE_ICONS: Record<
  WorkspaceRoute,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  landing: LayoutDashboard,
  dashboard: LayoutDashboard,
  profile: User,
  'resume-builder': FilePenLine,
  'resume-upload': Upload,
  'resume-analysis': FileSearch,
  'skill-gap': Target,
  roadmap: Map,
  'career-guide': MessageSquare,
  companies: Briefcase,
  'company-directory': Building2,
};

const NAV_GROUP_ORDER: NavGroupId[] = ['Overview', 'Resumes', 'Growth Plan', 'Opportunities'];

const NAV_GROUPS = NAV_GROUP_ORDER.map((groupLabel) => ({
  label: groupLabel,
  items: WORKSPACE_ROUTE_LIST.filter((meta) => meta.navGroup === groupLabel),
}));

export function WorkspaceShell({
  onNavigate,
  userLabel,
  isPreviewMode,
  onSignInGoogle,
  onLogout,
  welcomeMessage,
  onClearWelcome,
  workspaceStatus,
  workspaceError,
  onRetryWorkspace,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const activeMeta = getRouteMetaByPath(location.pathname) ?? ROUTE_META.dashboard;
  const activeRoute = activeMeta.id;

  const handleNavClick = (route: WorkspaceRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const renderSidebarLinks = () => (
    <nav aria-label="Workspace navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="px-3 text-xs font-medium text-[var(--text-muted)]">{group.label}</p>
          <ul className="mt-1.5 space-y-0.5">
            {group.items.map((item) => {
              const Icon = ROUTE_ICONS[item.id];
              const isActive = activeRoute === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full min-h-[40px] items-center gap-2.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-150 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex h-16 items-center border-b border-[var(--border-hairline)] px-6">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="inline-flex items-center gap-2.5 font-display text-base font-bold tracking-[-0.03em] text-[var(--text-primary)] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)] rounded-md"
          >
            <span
              className="antigravity-iridescent inline-block h-4 w-[3px] rounded-full shrink-0"
              aria-hidden="true"
            />
            <span>AI Career Assistant</span>
          </button>
        </div>

        {renderSidebarLinks()}

        <div className="border-t border-[var(--border-hairline)] p-4">
          <p className="truncate text-xs font-medium text-[var(--text-primary)]">{userLabel}</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {isPreviewMode ? 'Interactive Preview' : 'Cloud-synced career workspace'}
          </p>
          <div className="mt-3">
            <ThemeToggle variant="segmented" className="w-full" />
          </div>
          <div className="mt-2.5">
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={onLogout}
              leftIcon={<LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              {isPreviewMode ? 'Exit Preview' : 'Sign Out'}
            </Button>
          </div>
        </div>
      </aside>

      {/* Accessible Mobile Navigation Drawer */}
      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="AI Career Assistant"
        side="left"
        footer={
          <div className="space-y-2.5">
            <ThemeToggle variant="segmented" className="w-full" />
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={onLogout}
              leftIcon={<LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              {isPreviewMode ? 'Exit Preview' : 'Sign Out'}
            </Button>
          </div>
        }
      >
        {renderSidebarLinks()}
      </Drawer>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 lg:h-16 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 sm:px-6 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring-focus)]"
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[var(--text-muted)]">Workspace</span>
              <span className="hidden sm:inline text-[var(--text-muted)]/60" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                {activeMeta.breadcrumbLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle variant="icon" className="lg:hidden" />
            {isPreviewMode ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  void onSignInGoogle();
                }}
              >
                Sign in to Save
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleNavClick('resume-builder')}
              >
                New Resume
              </Button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {welcomeMessage && (
            <div
              role="status"
              className="mb-6 flex items-start justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-ink)]"
            >
              <p>{welcomeMessage}</p>
              <button
                type="button"
                onClick={onClearWelcome}
                aria-label="Dismiss welcome message"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--accent-ink)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          )}

          {workspaceStatus === 'ready' ? (
            <ErrorBoundary
              scope="workspace"
              resetKey={location.pathname}
              onReturnToDashboard={() => handleNavClick('dashboard')}
            >
              <Outlet />
            </ErrorBoundary>
          ) : workspaceStatus === 'error' ? (
            <div
              role="alert"
              className="flex min-h-[40vh] flex-col items-center justify-center px-4 text-center"
            >
              <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm">
                <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Your workspace is not ready yet
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {workspaceError || 'We could not sync your workspace. Please try again.'}
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  className="mt-5"
                  onClick={onRetryWorkspace}
                >
                  Retry workspace sync
                </Button>
              </div>
            </div>
          ) : (
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-[40vh] items-center justify-center px-4"
            >
              <div className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4 shadow-sm">
                <span
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent-ink)]"
                />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Preparing your secure workspace
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Loading your account and profile data…
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
