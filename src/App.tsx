import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ApiError, apiFetch, downloadPdfBlob } from './lib/api-client';
import {
  calculateRoadmapProgress,
  computeDeterministicAtsScore,
  combineAtsScore,
  extractJdKeywords,
  summarizeJdTitle,
  rankCompaniesForCandidate,
} from './lib/career-math';
import { evaluateCareerChatScope } from './lib/career-scope';
import { createInitialDemoContext, INITIAL_DEMO_CHAT } from './lib/demo-data';
import { readPreviewSnapshot, writePreviewSnapshot } from './lib/preview-storage';
import { getDocumentTitle, getRoutePath } from './lib/route-meta';
import { ROLE_ROADMAP_PRESETS, buildRoadmapFromPreset } from './lib/roadmap-presets';
import { RequestCache } from './lib/request-cache';
import { resolveWorkspaceAvailability } from './lib/workspace-access';
import { shouldLoadCompanyDirectory } from './lib/company-directory';
import {
  normalizeContextAnalysisHistory,
  shouldLoadCareerGuideHistory,
} from './lib/workspace-hydration';
import type { ProfileUpdateInput, ResumeContent, RoadmapItemStatus } from './lib/schemas';
import type {
  ChatMessageRecord,
  CompanyRecord,
  ResumeAnalysisHistoryItem,
  ResumeAnalysisRecord,
  ResumeRecord,
  SkillGapRecord,
  UserContextData,
  WorkspaceContextResponse,
  WorkspaceRoute,
} from './types/career';
import { WorkspaceShell } from './components/WorkspaceShell';
import { ToastProvider } from './components/ui';

const LandingPage = lazy(() =>
  import('./components/LandingPage').then(({ LandingPage }) => ({ default: LandingPage }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then(({ DashboardView }) => ({ default: DashboardView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then(({ ProfileView }) => ({ default: ProfileView }))
);
const ResumeBuilderView = lazy(() =>
  import('./components/ResumeBuilderView').then(({ ResumeBuilderView }) => ({
    default: ResumeBuilderView,
  }))
);
const ResumeUploadView = lazy(() =>
  import('./components/ResumeUploadView').then(({ ResumeUploadView }) => ({
    default: ResumeUploadView,
  }))
);
const ResumeAnalysisView = lazy(() =>
  import('./components/ResumeAnalysisView').then(({ ResumeAnalysisView }) => ({
    default: ResumeAnalysisView,
  }))
);
const SkillGapView = lazy(() =>
  import('./components/SkillGapView').then(({ SkillGapView }) => ({ default: SkillGapView }))
);
const RoadmapView = lazy(() =>
  import('./components/RoadmapView').then(({ RoadmapView }) => ({ default: RoadmapView }))
);
const CareerGuideView = lazy(() =>
  import('./components/CareerGuideView').then(({ CareerGuideView }) => ({
    default: CareerGuideView,
  }))
);
const CompanyDirectoryView = lazy(() =>
  import('./components/CompaniesView').then(({ CompanyDirectoryView }) => ({
    default: CompanyDirectoryView,
  }))
);
const CompanySuggestionsView = lazy(() =>
  import('./components/CompaniesView').then(({ CompanySuggestionsView }) => ({
    default: CompanySuggestionsView,
  }))
);
const NotFoundView = lazy(() =>
  import('./components/NotFoundView').then(({ NotFoundView }) => ({ default: NotFoundView }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] items-center justify-center bg-[var(--bg-canvas)] px-4 text-[var(--text-primary)]"
    >
      <div className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4 shadow-sm">
        <span
          aria-hidden="true"
          className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent-ink)]"
        />
        <div>
          <p className="text-sm font-semibold">Loading AI Career Assistant</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Preparing your page…</p>
        </div>
      </div>
    </div>
  );
}

function SuspendedRoute({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteLoadingFallback />}>{children}</Suspense>;
}

const EMPTY_CONTEXT: UserContextData = {
  profile: null,
  resumes: [],
  latestResume: null,
  latestAnalysis: null,
  analysisHistory: [],
  latestSkillGap: null,
  activeRoadmap: null,
  companySuggestions: [],
};

function CareerAppInner() {
  const {
    firebaseUser,
    authLoading,
    accountSyncStatus,
    accountSyncError,
    isPreviewMode,
    welcomeMessage,
    authError,
    getIdToken,
    signInWithGoogle,
    enterPreviewMode,
    logout,
    retryAccountSync,
    clearWelcome,
    clearAuthError,
  } = useAuth();

  const isInWorkspace = Boolean(firebaseUser || isPreviewMode);
  const navigate = useNavigate();
  const location = useLocation();
  const previewHydratedRef = useRef(false);

  const [context, setContext] = useState<UserContextData>(EMPTY_CONTEXT);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextUserId, setContextUserId] = useState<string | null>(null);
  const [contextLoadError, setContextLoadError] = useState<{
    userId: string;
    message: string;
  } | null>(null);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [companiesError, setCompaniesError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([]);
  const [editingResume, setEditingResume] = useState<ResumeRecord | null>(null);
  const [selectedAnalysisResumeId, setSelectedAnalysisResumeId] = useState<number | null>(null);
  const [selectedAnalysis, setSelectedAnalysis] = useState<ResumeAnalysisRecord | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<ResumeAnalysisHistoryItem[]>([]);
  const [chatHistoryLoading, setChatHistoryLoading] = useState(false);
  const [chatHistoryError, setChatHistoryError] = useState<string | null>(null);
  const [previewHistoryByResume, setPreviewHistoryByResume] = useState<
    Record<number, ResumeAnalysisHistoryItem[]>
  >({});
  const [careerGuideInitialPrompt, setCareerGuideInitialPrompt] = useState<string | null>(null);
  const [chatHistoryCache] = useState(() => new RequestCache<ChatMessageRecord[]>());
  const [companyCache] = useState(() => new RequestCache<CompanyRecord[]>());
  const [analysisHistoryCache] = useState(
    () => new RequestCache<ResumeAnalysisHistoryItem[]>()
  );
  const chatLoadedForUidRef = useRef<string | null>(null);
  const selectedAnalysisResumeIdRef = useRef<number | null>(null);
  const activeFirebaseUidRef = useRef<string | null>(firebaseUser?.uid ?? null);
  const contextAuthUidRef = useRef<string | null>(null);
  const initialContextLoadUidRef = useRef<string | null>(null);
  const contextRequestGenerationRef = useRef(0);
  activeFirebaseUidRef.current = firebaseUser?.uid ?? null;
  selectedAnalysisResumeIdRef.current = selectedAnalysisResumeId;

  const navigateToRoute = useCallback(
    (next: WorkspaceRoute) => {
      if (next === 'resume-builder') {
        setEditingResume(null);
      }
      navigate(getRoutePath(next));
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
    previewHydratedRef.current = false;
    await logout();
    navigate('/', { replace: true });
  }, [logout, navigate]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.title = getDocumentTitle(location.pathname);
  }, [location.pathname]);

  const loadCompanies = useCallback(
    async (token?: string | null, forceRefresh = false): Promise<CompanyRecord[] | null> => {
      if (forceRefresh) companyCache.clear();
      const requestVersion = companyCache.version;
      const cachedCompanies = companyCache.get('directory');

      if (cachedCompanies) {
        setCompanies((prev) => {
          const customPreview = prev.filter((company) => company.userId === 1);
          if (customPreview.length === 0) return cachedCompanies;
          const existingIds = new Set(cachedCompanies.map((company) => company.id));
          return [
            ...customPreview.filter((company) => !existingIds.has(company.id)),
            ...cachedCompanies,
          ];
        });
        setCompaniesError(null);
        setCompaniesLoading(false);
        return cachedCompanies;
      }

      setCompaniesLoading(true);
      setCompaniesError(null);
      try {
        const loadedCompanies = await companyCache.load('directory', async () => {
          const response = await apiFetch<{ companies: CompanyRecord[] }>('/api/companies', {
            token,
            retryOnTransient: true,
          });
          return response.companies;
        });
        if (!companyCache.isCurrent(requestVersion)) return null;

        setCompanies((prev) => {
          const customPreview = prev.filter((company) => company.userId === 1);
          if (customPreview.length === 0) return loadedCompanies;
          const existingIds = new Set(loadedCompanies.map((company) => company.id));
          return [
            ...customPreview.filter((company) => !existingIds.has(company.id)),
            ...loadedCompanies,
          ];
        });
        return loadedCompanies;
      } catch (err) {
        if (companyCache.isCurrent(requestVersion)) {
          const message =
            err instanceof Error ? err.message : 'Unable to load the company directory.';
          console.error('Failed to load companies directory:', err);
          setCompaniesError(message);
        }
        return null;
      } finally {
        if (companyCache.isCurrent(requestVersion)) setCompaniesLoading(false);
      }
    },
    [companyCache]
  );

  useEffect(() => {
    if (shouldLoadCompanyDirectory(location.pathname)) {
      void loadCompanies();
    }
  }, [location.pathname, loadCompanies]);

  const fetchAnalysisHistory = useCallback(
    async (
      resumeId: number,
      tokenOverride?: string | null
    ): Promise<ResumeAnalysisHistoryItem[]> => {
      if (!firebaseUser) return [];
      const userId = firebaseUser.uid;
      const requestVersion = analysisHistoryCache.version;
      const cacheKey = `${userId}:${resumeId}`;
      try {
        const analyses = await analysisHistoryCache.load(
          cacheKey,
          async () => {
            const token = tokenOverride ?? (await getIdToken());
            const res = await apiFetch<{ analyses: ResumeAnalysisHistoryItem[] }>(
              `/api/resumes/${resumeId}/analyses`,
              { token }
            );
            return res.analyses;
          }
        );
        if (
          activeFirebaseUidRef.current !== userId ||
          !analysisHistoryCache.isCurrent(requestVersion)
        ) {
          return [];
        }
        if (selectedAnalysisResumeIdRef.current === resumeId) {
          setAnalysisHistory(analyses);
          setContext((prev) => ({ ...prev, analysisHistory: analyses }));
        }
        return analyses;
      } catch {
        if (
          activeFirebaseUidRef.current === userId &&
          analysisHistoryCache.isCurrent(requestVersion) &&
          selectedAnalysisResumeIdRef.current === resumeId
        ) {
          setAnalysisHistory([]);
          setContext((prev) => ({ ...prev, analysisHistory: [] }));
        }
        return [];
      }
    },
    [analysisHistoryCache, firebaseUser, getIdToken]
  );

  const loadChatHistory = useCallback(async () => {
    if (!firebaseUser || isPreviewMode) return;
    const userId = firebaseUser.uid;
    if (chatLoadedForUidRef.current === userId) return;

    const requestVersion = chatHistoryCache.version;
    setChatHistoryError(null);
    setChatHistoryLoading(true);

    const loadMessages = async (forceRefresh: boolean) => {
      const token = await getIdToken(forceRefresh);
      const response = await apiFetch<{ messages: ChatMessageRecord[] }>('/api/chat', {
        token,
        retryOnTransient: true,
      });
      return response.messages;
    };

    try {
      const messages = await chatHistoryCache.load(userId, async () => {
        try {
          return await loadMessages(false);
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            return loadMessages(true);
          }
          throw error;
        }
      });
      if (
        activeFirebaseUidRef.current !== userId ||
        !chatHistoryCache.isCurrent(requestVersion)
      ) {
        return;
      }
      chatLoadedForUidRef.current = userId;
      setChatMessages(messages);
    } catch (error) {
      if (
        activeFirebaseUidRef.current !== userId ||
        !chatHistoryCache.isCurrent(requestVersion)
      ) {
        return;
      }
      console.error('Unable to load Career Guide chat history:', error);
      setChatHistoryError(
        error instanceof Error ? error.message : 'Unable to load your saved conversations.'
      );
    } finally {
      if (
        activeFirebaseUidRef.current === userId &&
        chatHistoryCache.isCurrent(requestVersion)
      ) {
        setChatHistoryLoading(false);
      }
    }
  }, [chatHistoryCache, firebaseUser, getIdToken, isPreviewMode]);

  const retryChatHistory = useCallback(() => {
    void loadChatHistory();
  }, [loadChatHistory]);

  const refreshContext = useCallback(async () => {
    if (!firebaseUser) return;
    const userId = firebaseUser.uid;
    const requestGeneration = ++contextRequestGenerationRef.current;
    setContextLoading(true);
    setContextLoadError(null);
    const loadWorkspaceContext = async (forceRefresh: boolean) => {
      const token = await getIdToken(forceRefresh);
      return apiFetch<WorkspaceContextResponse>('/api/me/context', {
        token,
        retryOnTransient: true,
      });
    };

    try {
      let ctxData: WorkspaceContextResponse;
      try {
        ctxData = await loadWorkspaceContext(false);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          ctxData = await loadWorkspaceContext(true);
        } else {
          throw err;
        }
      }

      if (
        activeFirebaseUidRef.current !== userId ||
        contextRequestGenerationRef.current !== requestGeneration
      ) {
        return;
      }
      const activeResumeId = selectedAnalysisResumeId ?? ctxData.latestResume?.id ?? null;
      const initialHistory = normalizeContextAnalysisHistory(
        ctxData.analysisHistory,
        activeResumeId
      );
      setContext({ ...ctxData, analysisHistory: initialHistory });
      setAnalysisHistory(initialHistory);
      if (ctxData.latestResume && !selectedAnalysisResumeId) {
        selectedAnalysisResumeIdRef.current = ctxData.latestResume.id;
        setSelectedAnalysisResumeId(ctxData.latestResume.id);
        setSelectedAnalysis(ctxData.latestAnalysis);
      }
      if (
        activeFirebaseUidRef.current !== userId ||
        contextRequestGenerationRef.current !== requestGeneration
      ) {
        return;
      }
      setContextUserId(userId);
    } catch (err) {
      console.error('Unable to refresh user context:', err);
      if (
        activeFirebaseUidRef.current === userId &&
        contextRequestGenerationRef.current === requestGeneration
      ) {
        setContextLoadError({
          userId,
          message: 'We could not load your workspace data. Please check your connection and retry.',
        });
      }
    } finally {
      if (
        activeFirebaseUidRef.current === userId &&
        contextRequestGenerationRef.current === requestGeneration
      ) {
        setContextLoading(false);
      }
    }
  }, [firebaseUser, getIdToken, selectedAnalysisResumeId]);

  // Wait for account initialization before loading authenticated workspace data.
  useEffect(() => {
    if (firebaseUser) {
      previewHydratedRef.current = false;
      if (contextAuthUidRef.current !== firebaseUser.uid) {
        contextAuthUidRef.current = firebaseUser.uid;
        initialContextLoadUidRef.current = null;
        chatHistoryCache.clear();
        analysisHistoryCache.clear();
        chatLoadedForUidRef.current = null;
        contextRequestGenerationRef.current += 1;
        setChatHistoryLoading(false);
        setChatHistoryError(null);
        setContext(EMPTY_CONTEXT);
        setChatMessages([]);
        setSelectedAnalysis(null);
        selectedAnalysisResumeIdRef.current = null;
        setSelectedAnalysisResumeId(null);
        setAnalysisHistory([]);
        setContextUserId(null);
        setContextLoadError(null);
        setContextLoading(accountSyncStatus !== 'synced');
      }
      if (
        accountSyncStatus === 'synced' &&
        initialContextLoadUidRef.current !== firebaseUser.uid
      ) {
        initialContextLoadUidRef.current = firebaseUser.uid;
        void refreshContext();
      }
    } else if (isPreviewMode) {
      if (contextAuthUidRef.current !== null) {
        contextAuthUidRef.current = null;
        initialContextLoadUidRef.current = null;
        chatHistoryCache.clear();
        analysisHistoryCache.clear();
        chatLoadedForUidRef.current = null;
        contextRequestGenerationRef.current += 1;
        setChatHistoryLoading(false);
        setChatHistoryError(null);
        setContext(EMPTY_CONTEXT);
        setChatMessages([]);
        setSelectedAnalysis(null);
        selectedAnalysisResumeIdRef.current = null;
        setSelectedAnalysisResumeId(null);
        setAnalysisHistory([]);
        setContextUserId(null);
        setContextLoadError(null);
      }
      if (previewHydratedRef.current) return;
      previewHydratedRef.current = true;

      const savedSnapshot = readPreviewSnapshot();
      if (savedSnapshot) {
        const syncedHistory =
          savedSnapshot.analysisHistory.length > 0
            ? savedSnapshot.analysisHistory
            : savedSnapshot.context.analysisHistory ?? [];
        setContext({
          ...savedSnapshot.context,
          analysisHistory: syncedHistory,
        });
        setChatMessages(
          savedSnapshot.chatMessages.length > 0 ? savedSnapshot.chatMessages : INITIAL_DEMO_CHAT
        );
        const selectedResumeId =
          savedSnapshot.selectedAnalysisResumeId ?? savedSnapshot.context.latestResume?.id ?? null;
        selectedAnalysisResumeIdRef.current = selectedResumeId;
        setSelectedAnalysisResumeId(selectedResumeId);
        setSelectedAnalysis(
          savedSnapshot.selectedAnalysis ?? savedSnapshot.context.latestAnalysis ?? null
        );
        setAnalysisHistory(syncedHistory);
        setPreviewHistoryByResume(savedSnapshot.previewHistoryByResume);
        if (savedSnapshot.customCompanies && savedSnapshot.customCompanies.length > 0) {
          setCompanies((prev) => {
            const existingIds = new Set(prev.map((c) => c.id));
            const toPrepend = savedSnapshot.customCompanies!.filter((c) => !existingIds.has(c.id));
            return toPrepend.length > 0 ? [...toPrepend, ...prev] : prev;
          });
        }
        return;
      }

      const demo = createInitialDemoContext(companies);
      const defaultResumeId = demo.latestResume?.id ?? null;
      const initialHistory: ResumeAnalysisHistoryItem[] =
        demo.latestAnalysis && defaultResumeId
          ? [
              {
                id: demo.latestAnalysis.id,
                atsScore: demo.latestAnalysis.atsScore,
                createdAt: demo.latestAnalysis.createdAt,
                hasJobDescription: Boolean(demo.latestAnalysis.report.hasJobDescription),
                modelName: demo.latestAnalysis.modelName,
              },
            ]
          : [];

      setContext({ ...demo, analysisHistory: initialHistory });
      setChatMessages(INITIAL_DEMO_CHAT);
      selectedAnalysisResumeIdRef.current = defaultResumeId;
      setSelectedAnalysisResumeId(defaultResumeId);
      setSelectedAnalysis(demo.latestAnalysis);
      setAnalysisHistory(initialHistory);
      if (defaultResumeId && initialHistory.length > 0) {
        setPreviewHistoryByResume({ [defaultResumeId]: initialHistory });
      }
    } else {
      previewHydratedRef.current = false;
      contextAuthUidRef.current = null;
      initialContextLoadUidRef.current = null;
      chatHistoryCache.clear();
      analysisHistoryCache.clear();
      chatLoadedForUidRef.current = null;
      contextRequestGenerationRef.current += 1;
      setChatHistoryLoading(false);
      setChatHistoryError(null);
      setContext(EMPTY_CONTEXT);
      setChatMessages([]);
      setSelectedAnalysis(null);
      selectedAnalysisResumeIdRef.current = null;
      setSelectedAnalysisResumeId(null);
      setAnalysisHistory([]);
      setPreviewHistoryByResume({});
      setEditingResume(null);
      setContextUserId(null);
      setContextLoadError(null);
      setContextLoading(false);
    }
  }, [
    firebaseUser,
    accountSyncStatus,
    isPreviewMode,
    companies,
    refreshContext,
    chatHistoryCache,
    analysisHistoryCache,
  ]);

  const workspaceAvailability = resolveWorkspaceAvailability({
    userId: firebaseUser?.uid ?? null,
    isPreviewMode,
    accountSyncStatus,
    contextUserId,
    contextErrorUserId: contextLoadError?.userId ?? null,
  });
  const workspaceError =
    firebaseUser && accountSyncStatus === 'error'
      ? accountSyncError
      : firebaseUser && contextLoadError?.userId === firebaseUser.uid
        ? contextLoadError.message
        : null;

  const retryWorkspace = useCallback(() => {
    if (firebaseUser && accountSyncStatus === 'error') {
      retryAccountSync();
      return;
    }
    if (firebaseUser) void refreshContext();
  }, [accountSyncStatus, firebaseUser, refreshContext, retryAccountSync]);

  useEffect(() => {
    if (
      !shouldLoadCareerGuideHistory({
        pathname: location.pathname,
        isAuthenticated: Boolean(firebaseUser),
        workspaceReady: workspaceAvailability === 'ready',
        isPreviewMode,
      }) ||
      chatHistoryError
    ) {
      return;
    }
    void loadChatHistory();
  }, [
    chatHistoryError,
    firebaseUser,
    isPreviewMode,
    loadChatHistory,
    location.pathname,
    workspaceAvailability,
  ]);

  useEffect(() => {
    if (
      !firebaseUser ||
      workspaceAvailability !== 'ready' ||
      (location.pathname !== '/dashboard' && location.pathname !== '/resumes/analysis')
    ) {
      return;
    }
    const resumeId = selectedAnalysisResumeId ?? context.latestResume?.id ?? null;
    if (resumeId !== null) void fetchAnalysisHistory(resumeId);
  }, [
    context.latestResume?.id,
    fetchAnalysisHistory,
    firebaseUser,
    location.pathname,
    selectedAnalysisResumeId,
    workspaceAvailability,
  ]);

  // Keep preview company suggestions hydrated once companies finish loading
  useEffect(() => {
    if (isPreviewMode && companies.length > 0 && context.companySuggestions.length === 0) {
      const fresh = createInitialDemoContext(companies);
      setContext((prev) => ({
        ...prev,
        companySuggestions: fresh.companySuggestions,
      }));
    }
  }, [isPreviewMode, companies, context.companySuggestions.length]);

  // Persist Preview Mode edits in sessionStorage so refreshes preserve state & route
  useEffect(() => {
    if (!isPreviewMode || firebaseUser || !previewHydratedRef.current || context.resumes.length === 0) {
      return;
    }
    writePreviewSnapshot({
      context,
      chatMessages,
      selectedAnalysisResumeId,
      selectedAnalysis,
      analysisHistory,
      previewHistoryByResume,
      customCompanies: companies.filter((c) => c.userId === 1),
    });
  }, [
    isPreviewMode,
    firebaseUser,
    context,
    chatMessages,
    selectedAnalysisResumeId,
    selectedAnalysis,
    analysisHistory,
    previewHistoryByResume,
    companies,
  ]);

  const handleSaveProfile = async (input: ProfileUpdateInput) => {
    if (isPreviewMode) {
      setContext((prev) => ({
        ...prev,
        profile: {
          id: prev.profile?.id ?? 1,
          userId: 1,
          ...input,
        },
      }));
      return;
    }
    const token = await getIdToken();
    const res = await apiFetch<{ profile: UserContextData['profile'] }>('/api/profile', {
      method: 'PUT',
      token,
      body: input,
    });
    setContext((prev) => ({ ...prev, profile: res.profile }));
  };

  const handleDeleteAccount = async () => {
    if (isPreviewMode) {
      await handleLogout();
      return;
    }
    const token = await getIdToken();
    await apiFetch('/api/me', { method: 'DELETE', token });
    await handleLogout();
  };

  const handleBuildResume = async (params: {
    title: string;
    content: ResumeContent;
    improveWithAi: boolean;
    editingId?: number;
  }): Promise<ResumeRecord> => {
    if (isPreviewMode) {
      const now = new Date().toISOString();
      const id = params.editingId ?? Date.now();
      const record: ResumeRecord = {
        id,
        userId: 1,
        title: params.title,
        source: 'BUILT',
        content: params.content,
        fileUrl: null,
        extractedText: null,
        createdAt: now,
        updatedAt: now,
      };
      setContext((prev) => {
        const exists = prev.resumes.some((r) => r.id === id);
        const resumes = exists
          ? prev.resumes.map((r) => (r.id === id ? record : r))
          : [record, ...prev.resumes];
        return { ...prev, resumes, latestResume: resumes[0] ?? null };
      });
      setEditingResume(record);
      return record;
    }

    const token = await getIdToken();
    if (params.editingId && !params.improveWithAi) {
      const res = await apiFetch<{ resume: ResumeRecord }>(`/api/resumes/${params.editingId}`, {
        method: 'PUT',
        token,
        body: { title: params.title, content: params.content },
      });
      await refreshContext();
      return res.resume;
    }

    const res = await apiFetch<{ resume: ResumeRecord }>('/api/resumes/build', {
      method: 'POST',
      token,
      body: {
        title: params.title,
        content: params.content,
        improveWithAi: params.improveWithAi,
      },
    });
    await refreshContext();
    return res.resume;
  };

  const handleUpdateResumeContent = async (
    resumeId: number,
    nextContent: ResumeContent
  ): Promise<ResumeRecord> => {
    const existing = context.resumes.find((r) => r.id === resumeId);
    const now = new Date().toISOString();

    if (isPreviewMode) {
      const updated: ResumeRecord = existing
        ? { ...existing, content: nextContent, updatedAt: now }
        : {
            id: resumeId,
            userId: 1,
            title: 'Updated Resume',
            source: 'BUILT',
            content: nextContent,
            fileUrl: null,
            extractedText: null,
            createdAt: now,
            updatedAt: now,
          };

      setContext((prev) => {
        const resumes = prev.resumes.map((r) => (r.id === resumeId ? updated : r));
        return {
          ...prev,
          resumes,
          latestResume: prev.latestResume?.id === resumeId ? updated : prev.latestResume,
          profile: prev.profile
            ? { ...prev.profile, skills: nextContent.skills }
            : prev.profile,
        };
      });
      setEditingResume((prev) => (prev?.id === resumeId ? updated : prev));
      return updated;
    }

    const token = await getIdToken();
    const res = await apiFetch<{ resume: ResumeRecord }>(`/api/resumes/${resumeId}`, {
      method: 'PUT',
      token,
      body: {
        title: existing?.title || 'Updated Resume',
        content: nextContent,
      },
    });

    setContext((prev) => {
      const resumes = prev.resumes.map((r) => (r.id === resumeId ? res.resume : r));
      return {
        ...prev,
        resumes,
        latestResume: prev.latestResume?.id === resumeId ? res.resume : prev.latestResume,
      };
    });
    setEditingResume((prev) => (prev?.id === resumeId ? res.resume : prev));
    return res.resume;
  };

  const handleUploadFile = async (file: File): Promise<ResumeRecord> => {
    if (isPreviewMode) {
      const now = new Date().toISOString();
      const id = Date.now();
      const baseTitle = file.name.replace(/\.(pdf|docx)$/i, '');
      const baseContent = context.latestResume?.content ?? createInitialDemoContext(companies).latestResume!.content;
      const uploaded: ResumeRecord = {
        id,
        userId: 1,
        title: baseTitle || 'Uploaded Resume',
        source: 'UPLOADED',
        content: { ...baseContent },
        fileUrl: null,
        extractedText: `Parsed from ${file.name}`,
        createdAt: now,
        updatedAt: now,
      };
      setContext((prev) => ({
        ...prev,
        resumes: [uploaded, ...prev.resumes],
        latestResume: uploaded,
      }));
      return uploaded;
    }

    const token = await getIdToken();
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiFetch<{ resume: ResumeRecord }>('/api/resumes/upload', {
      method: 'POST',
      token,
      formData,
    });
    await refreshContext();
    return res.resume;
  };

  const handleDeleteResume = async (resumeId: number) => {
    if (isPreviewMode) {
      setContext((prev) => {
        const resumes = prev.resumes.filter((r) => r.id !== resumeId);
        return { ...prev, resumes, latestResume: resumes[0] ?? null };
      });
      return;
    }
    const token = await getIdToken();
    await apiFetch(`/api/resumes/${resumeId}`, { method: 'DELETE', token });
    await refreshContext();
  };

  const handleDownloadPdf = async (resume: ResumeRecord | { content: ResumeContent }) => {
    const safeName =
      resume.content.personal.fullName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'Resume';

    if ('id' in resume && firebaseUser && !isPreviewMode) {
      const token = await getIdToken();
      await downloadPdfBlob(`/api/resumes/${resume.id}/pdf`, {
        method: 'GET',
        token,
        filename: `${safeName}_Resume.pdf`,
      });
      return;
    }

    // Stateless ATS PDF renderer for preview or unsaved drafts
    await downloadPdfBlob('/api/preview/pdf', {
      method: 'POST',
      body: { content: resume.content },
      filename: `${safeName}_Resume.pdf`,
    });
  };

  const handleDownloadCareerReport = async () => {
    const candidateName =
      context.profile?.fullName ||
      context.latestResume?.content.personal.fullName ||
      firebaseUser?.displayName ||
      'Candidate';
    const safeName = candidateName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'Career';

    if (firebaseUser && !isPreviewMode) {
      const token = await getIdToken();
      await downloadPdfBlob('/api/report/pdf', {
        method: 'GET',
        token,
        filename: `${safeName}_Career_Report.pdf`,
      });
      return;
    }

    const activeAnalysisForReport = selectedAnalysis ?? context.latestAnalysis;
    await downloadPdfBlob('/api/preview/report-pdf', {
      method: 'POST',
      body: {
        candidateName,
        email: firebaseUser?.email || 'asha.rao@example.com',
        targetRole:
          context.latestSkillGap?.targetRole ||
          context.activeRoadmap?.targetRole ||
          context.profile?.targetRole ||
          'Full-Stack Software Engineer',
        resumeTitle: context.latestResume?.title || 'Saved Resume',
        atsScore: activeAnalysisForReport?.atsScore ?? null,
        analysisReport: activeAnalysisForReport?.report ?? null,
        skillGap: context.latestSkillGap
          ? {
              targetRole: context.latestSkillGap.targetRole,
              existingSkills: context.latestSkillGap.existingSkills,
              missingSkills: context.latestSkillGap.missingSkills,
              recommendedSkills: context.latestSkillGap.recommendedSkills,
            }
          : null,
        roadmap: context.activeRoadmap
          ? {
              targetRole: context.activeRoadmap.targetRole,
              percentage: context.activeRoadmap.progress.percentage,
              completedItems: context.activeRoadmap.progress.completedItems,
              inProgressItems: context.activeRoadmap.progress.inProgressItems,
              totalItems: context.activeRoadmap.progress.totalItems,
              items: context.activeRoadmap.items.map((item) => ({
                phaseTitle: item.phaseTitle,
                title: item.title,
                status: item.status,
              })),
            }
          : null,
        matchedCompanies: context.companySuggestions.map((s) => ({
          name: s.company.name,
          industry: s.company.industry,
          location: s.company.location,
          reason: s.reason,
        })),
      },
      filename: `${safeName}_Career_Report.pdf`,
    });
  };

  const handleSelectResumeForAnalysis = async (resumeId: number) => {
    selectedAnalysisResumeIdRef.current = resumeId;
    setSelectedAnalysisResumeId(resumeId);
    navigate(getRoutePath('resume-analysis'));

    if (isPreviewMode) {
      if (context.latestAnalysis?.resumeId === resumeId) {
        setSelectedAnalysis(context.latestAnalysis);
      } else {
        setSelectedAnalysis(null);
      }
      const nextHistory = previewHistoryByResume[resumeId] ?? [];
      setAnalysisHistory(nextHistory);
      setContext((prev) => ({ ...prev, analysisHistory: nextHistory }));
      return;
    }

    try {
      const token = await getIdToken();
      const [latestRes, history] = await Promise.all([
        apiFetch<{ analysis: ResumeAnalysisRecord | null }>(
          `/api/resumes/${resumeId}/analysis`,
          { token }
        ),
        fetchAnalysisHistory(resumeId, token),
      ]);
      setSelectedAnalysis(latestRes.analysis);
      setAnalysisHistory(history);
      setContext((prev) => ({ ...prev, analysisHistory: history }));
    } catch {
      setSelectedAnalysis(null);
      setAnalysisHistory([]);
      setContext((prev) => ({ ...prev, analysisHistory: [] }));
    }
  };

  const handleRunAnalysis = async (
    resumeId: number,
    targetRole: string,
    jobDescription?: string
  ) => {
    const trimmedJd = typeof jobDescription === 'string' ? jobDescription.trim() : '';
    const effectiveJd = trimmedJd.length > 0 ? trimmedJd : undefined;

    if (isPreviewMode) {
      const target = context.resumes.find((r) => r.id === resumeId);
      if (!target) return;
      const det = computeDeterministicAtsScore(target.content, targetRole, effectiveJd);

      const resumeCorpus = [
        target.content.summary,
        ...target.content.skills,
        ...target.content.experience.flatMap((e) => [e.role, ...e.bullets]),
        ...target.content.projects.flatMap((p) => [p.name, p.techStack, p.description]),
      ]
        .join(' ')
        .toLowerCase();

      const jdKeywords = effectiveJd ? extractJdKeywords(effectiveJd) : [];
      const missingJdKeywords = jdKeywords
        .filter((kw) => !resumeCorpus.includes(kw))
        .slice(0, 6);
      const aiRubricScore = effectiveJd
        ? Math.min(94, Math.max(58, 65 + Math.round((det.keywordScore / 15) * 26)))
        : 83;

      const atsScore = combineAtsScore(det.deterministicTotal, aiRubricScore);
      const createdAt = new Date().toISOString();
      const analysisId = Date.now();

      const report: ResumeAnalysisRecord = {
        id: analysisId,
        resumeId,
        userId: 1,
        atsScore,
        modelName: 'gemini-4-hydrogen',
        createdAt,
        report: {
          structure: [
            'Linear single-column section hierarchy verified for ATS extraction.',
            'Full name and contact metadata appear cleanly at the top.',
          ],
          missingKeywords: effectiveJd
            ? missingJdKeywords.length > 0
              ? missingJdKeywords
              : ['System Design', 'Observability']
            : ['Docker', 'CI/CD', 'System Design', 'Redis', 'Observability'],
          weakSections: [
            {
              section: 'Skills',
              issue: effectiveJd
                ? `Mirror high-priority terminology from the pasted JD (${missingJdKeywords.slice(0, 3).join(', ') || 'core requirements'}).`
                : `Add deployment and observability keywords expected for ${targetRole || 'this role'}.`,
              priority: 'high',
            },
            {
              section: 'Projects',
              issue: 'Include quantified user scale or latency metrics on every flagship project.',
              priority: 'medium',
            },
          ],
          suggestions: effectiveJd
            ? [
                'Weave the missing Job Description keywords organically into your Experience bullets and Skills section.',
                'Lead your top two experience bullets with metrics matching the JD responsibilities.',
                'Align your summary phrasing to reflect the exact role focus in the posting.',
              ]
            : [
                'Lead every bullet with a strong action verb and measurable outcome.',
                'Align the summary wording directly to your chosen target role.',
                'Include live demo or repository links for your top two projects.',
              ],
          rewrittenExamples: [
            {
              section: 'Summary',
              before: target.content.summary || 'Software developer looking for engineering roles.',
              after: effectiveJd
                ? `${targetRole || 'Software Engineer'} aligned to ${summarizeJdTitle(effectiveJd)} with hands-on experience in ${target.content.skills.slice(0, 4).join(', ') || 'modern web systems'} and measurable production delivery.`
                : `${targetRole || 'Software Engineer'} experienced in ${target.content.skills.slice(0, 4).join(', ') || 'modern web systems'} with proven delivery of reliable, measurable applications.`,
            },
          ],
          missingSkills: effectiveJd
            ? missingJdKeywords.slice(0, 4)
            : ['Docker', 'Redis Caching', 'System Design'],
          deterministicBreakdown: {
            ...det,
            aiRubricScore,
          },
          hasJobDescription: Boolean(effectiveJd),
          ...(effectiveJd ? { jdTitleOrSummary: summarizeJdTitle(effectiveJd) } : {}),
        },
      };

      const historyEntry: ResumeAnalysisHistoryItem = {
        id: analysisId,
        atsScore,
        createdAt,
        hasJobDescription: Boolean(effectiveJd),
        modelName: report.modelName,
      };

      const existingHistory = previewHistoryByResume[resumeId] ?? analysisHistory;
      const nextList = [...existingHistory, historyEntry].slice(-15);

      setSelectedAnalysis(report);
      setPreviewHistoryByResume((prev) => ({ ...prev, [resumeId]: nextList }));
      setAnalysisHistory(nextList);
      setContext((prev) => ({ ...prev, latestAnalysis: report, analysisHistory: nextList }));
      return;
    }

    const token = await getIdToken();
    const res = await apiFetch<{ analysis: ResumeAnalysisRecord }>(
      `/api/resumes/${resumeId}/analyze`,
      {
        method: 'POST',
        token,
        body: {
          targetRole,
          ...(effectiveJd ? { jobDescription: effectiveJd } : {}),
        },
      }
    );
    setSelectedAnalysis(res.analysis);
    setContext((prev) => ({ ...prev, latestAnalysis: res.analysis }));
    analysisHistoryCache.clear();
    await fetchAnalysisHistory(resumeId);
  };

  const handleRunSkillGap = async (targetRole: string) => {
    if (isPreviewMode) {
      const currentSkills = context.profile?.skills ?? [];
      const mockGap: SkillGapRecord = {
        id: Date.now(),
        userId: 1,
        resumeId: context.latestResume?.id ?? null,
        targetRole,
        existingSkills: currentSkills.slice(0, 7),
        missingSkills: ['Docker & Containers', 'System Design Patterns', 'Automated CI/CD', 'Caching (Redis)'],
        recommendedSkills: ['Playwright End-to-End Testing', 'Cloud Observability', 'Query Tuning'],
        createdAt: new Date().toISOString(),
      };
      setContext((prev) => ({
        ...prev,
        latestSkillGap: mockGap,
        profile: prev.profile ? { ...prev.profile, targetRole } : prev.profile,
      }));
      return;
    }

    const token = await getIdToken();
    const res = await apiFetch<{ skillGap: SkillGapRecord }>('/api/skill-gap', {
      method: 'POST',
      token,
      body: { targetRole, resumeId: context.latestResume?.id },
    });
    setContext((prev) => ({
      ...prev,
      latestSkillGap: res.skillGap,
      profile: prev.profile ? { ...prev.profile, targetRole } : prev.profile,
    }));
  };

  const handleGenerateRoadmap = async (targetRoleOverride?: string) => {
    const resolvedRole =
      targetRoleOverride?.trim() ||
      context.latestSkillGap?.targetRole ||
      context.profile?.targetRole ||
      'Full-Stack Software Engineer';

    if (isPreviewMode) {
      const matchedPreset = ROLE_ROADMAP_PRESETS.find(
        (p) => p.roleTitle.toLowerCase() === resolvedRole.toLowerCase()
      );
      const nextRoadmap = matchedPreset
        ? buildRoadmapFromPreset(matchedPreset)
        : {
            ...createInitialDemoContext(companies).activeRoadmap!,
            targetRole: resolvedRole,
          };
      setContext((prev) => ({
        ...prev,
        activeRoadmap: nextRoadmap,
        profile: prev.profile ? { ...prev.profile, targetRole: resolvedRole } : prev.profile,
      }));
      navigate(getRoutePath('roadmap'));
      return;
    }

    const token = await getIdToken();
    const res = await apiFetch<{ roadmap: UserContextData['activeRoadmap'] }>('/api/roadmap', {
      method: 'POST',
      token,
      body: { targetRole: resolvedRole },
    });
    setContext((prev) => ({
      ...prev,
      activeRoadmap: res.roadmap,
      profile: prev.profile ? { ...prev.profile, targetRole: resolvedRole } : prev.profile,
    }));
    navigate(getRoutePath('roadmap'));
  };

  const handleUpdateRoadmapItem = async (itemId: number, status: RoadmapItemStatus) => {
    if (isPreviewMode) {
      setContext((prev) => {
        if (!prev.activeRoadmap) return prev;
        const items = prev.activeRoadmap.items.map((item) =>
          item.id === itemId
            ? { ...item, status, completedAt: status === 'COMPLETED' ? new Date().toISOString() : null }
            : item
        );
        return {
          ...prev,
          activeRoadmap: {
            ...prev.activeRoadmap,
            items,
            progress: calculateRoadmapProgress(items),
          },
        };
      });
      return;
    }

    const token = await getIdToken();
    const res = await apiFetch<{
      item: { id: number; status: string; completedAt: string | null };
      progress: UserContextData['activeRoadmap'] extends infer R
        ? R extends { progress: infer P }
          ? P
          : never
        : never;
    }>(`/api/roadmap/items/${itemId}`, {
      method: 'PATCH',
      token,
      body: { status },
    });

    setContext((prev) => {
      if (!prev.activeRoadmap) return prev;
      const items = prev.activeRoadmap.items.map((item) =>
        item.id === itemId
          ? { ...item, status: res.item.status, completedAt: res.item.completedAt }
          : item
      );
      return {
        ...prev,
        activeRoadmap: {
          ...prev.activeRoadmap,
          items,
          progress: res.progress,
        },
      };
    });
  };

  const handleSendChat = async (message: string) => {
    if (isPreviewMode) {
      const now = new Date().toISOString();
      const userMsg: ChatMessageRecord = {
        id: Date.now(),
        userId: 1,
        role: 'USER',
        content: message,
        createdAt: now,
      };
      const scopeCheck = evaluateCareerChatScope(message, context, chatMessages);
      let replyText: string;

      if (!scopeCheck.allowed && scopeCheck.refusalMessage) {
        replyText = scopeCheck.refusalMessage;
      } else if (scopeCheck.kind === 'greeting' && scopeCheck.greetingMessage) {
        replyText = scopeCheck.greetingMessage;
      } else {
        const role =
          context.latestSkillGap?.targetRole ||
          context.activeRoadmap?.targetRole ||
          context.profile?.targetRole ||
          'your target role';
        const pct = context.activeRoadmap?.progress.percentage ?? 0;
        const missing = (context.latestSkillGap?.missingSkills || ['Docker', 'System Design'])
          .slice(0, 2)
          .join(' and ');
        replyText = `Based on your current ${role} context (${pct}% roadmap complete, latest ATS score ${context.latestAnalysis?.atsScore ?? 'pending'}/100): focus next on closing ${missing}. Complete your active Phase 2 milestone, then add that project with a real metric to your resume before applying to your matched companies.\n\n(Sign in with Google anytime for live personalised AI guidance saved to your account.)`;
      }

      const assistantMsg: ChatMessageRecord = {
        id: Date.now() + 1,
        userId: 1,
        role: 'ASSISTANT',
        content: replyText,
        createdAt: now,
      };
      setChatMessages((prev) => [...prev, userMsg, assistantMsg]);
      return;
    }

    const token = await getIdToken();
    const res = await apiFetch<{
      userMessage: ChatMessageRecord;
      assistantMessage: ChatMessageRecord;
    }>('/api/chat', {
      method: 'POST',
      token,
      body: { message },
    });
    setChatMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
  };

  const handleClearChat = async () => {
    if (isPreviewMode) {
      setChatMessages([]);
      return;
    }
    const token = await getIdToken();
    await apiFetch('/api/chat', { method: 'DELETE', token });
    setChatMessages([]);
  };

  const handleGenerateCompanySuggestions = async () => {
    if (isPreviewMode) {
      const availableCompanies = await loadCompanies();
      if (!availableCompanies) {
        throw new Error('Unable to load the company directory. Please retry.');
      }
      const targetRole =
        context.latestSkillGap?.targetRole ||
        context.profile?.targetRole ||
        context.latestResume?.content.personal.targetRole ||
        'Full-Stack Software Engineer';
      const candidateSkills = Array.from(
        new Set([
          ...(context.profile?.skills ?? []),
          ...(context.latestResume?.content.skills ?? []),
          ...(context.latestSkillGap?.existingSkills ?? []),
        ])
      );
      const ranked = rankCompaniesForCandidate(
        availableCompanies,
        candidateSkills,
        targetRole
      ).slice(0, 6);
      setContext((prev) => ({
        ...prev,
        companySuggestions: ranked.map((entry, idx) => ({
          id: Date.now() + idx,
          companyId: entry.company.id,
          reason: entry.reason,
          createdAt: new Date().toISOString(),
          company: entry.company,
        })),
      }));
      return;
    }

    const token = await getIdToken();
    const res = await apiFetch<{ suggestions: UserContextData['companySuggestions'] }>(
      '/api/company-suggestions',
      { method: 'POST', token }
    );
    setContext((prev) => ({ ...prev, companySuggestions: res.suggestions }));
  };

  const handleSelectSkillForGuide = (skill: string) => {
    const role = context.latestSkillGap?.targetRole || context.profile?.targetRole || 'Software Engineer';
    setCareerGuideInitialPrompt(`Create a practical 7-day learning plan for ${skill} tailored to my target role as a ${role}.`);
    navigate(getRoutePath('career-guide'));
  };

  const handleAddCustomCompany = async (input: {
    name: string;
    industry: string;
    location: string;
    careerPageUrl: string;
    roles: string[];
  }) => {
    if (isPreviewMode) {
      const newComp: CompanyRecord = {
        id: Date.now(),
        userId: 1,
        ...input,
      };
      setCompanies((prev) => [newComp, ...prev]);
      return;
    }

    const token = await getIdToken();
    await apiFetch('/api/companies/custom', {
      method: 'POST',
      token,
      body: input,
    });
    const refreshedCompanies = await loadCompanies(token, true);
    if (!refreshedCompanies) {
      throw new Error('Company was added, but the directory could not be refreshed. Please retry.');
    }
  };

  const handleDeleteCustomCompany = async (id: number) => {
    if (isPreviewMode) {
      setCompanies((prev) => prev.filter((c) => c.id !== id));
      return;
    }

    const token = await getIdToken();
    await apiFetch(`/api/companies/custom/${id}`, {
      method: 'DELETE',
      token,
    });
    const refreshedCompanies = await loadCompanies(token, true);
    if (!refreshedCompanies) {
      throw new Error('Company was deleted, but the directory could not be refreshed. Please retry.');
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
        <p className="text-sm font-medium text-[var(--text-muted)]">Loading AI Career Assistant...</p>
      </div>
    );
  }

  const userLabel = firebaseUser?.displayName || firebaseUser?.email || context.profile?.fullName || 'Preview User';
  const userEmail = firebaseUser?.email || 'asha.rao@example.com';
  const shouldAutoEnterDashboard =
    isInWorkspace && new URLSearchParams(location.search).get('autostart') === '1';

  return (
    <Routes>
      <Route
        path="/"
        element={
          shouldAutoEnterDashboard ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <SuspendedRoute>
              <LandingPage
                onSignIn={async () => {
                  const ok = await signInWithGoogle();
                  if (ok) navigate('/dashboard');
                  return ok;
                }}
                onEnterPreview={() => {
                  enterPreviewMode();
                  navigate('/dashboard');
                }}
                authError={authError}
                onClearAuthError={clearAuthError}
              />
            </SuspendedRoute>
          )
        }
      />

      <Route
        element={
          isInWorkspace ? (
            <WorkspaceShell
              onNavigate={navigateToRoute}
              userLabel={userLabel}
              isPreviewMode={isPreviewMode}
              onSignInGoogle={signInWithGoogle}
              onLogout={handleLogout}
              welcomeMessage={welcomeMessage}
              onClearWelcome={clearWelcome}
              workspaceStatus={workspaceAvailability}
              workspaceError={workspaceError}
              onRetryWorkspace={retryWorkspace}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      >
        <Route
          path="/dashboard"
          element={
            <SuspendedRoute>
              <DashboardView
                context={context}
                analysisHistory={analysisHistory}
                loading={contextLoading}
                onNavigate={navigateToRoute}
                onSelectResumeForAnalysis={handleSelectResumeForAnalysis}
                onDownloadReport={handleDownloadCareerReport}
                onUpdateRoadmapItemStatus={(id, status) =>
                  handleUpdateRoadmapItem(id, status as RoadmapItemStatus)
                }
                onSelectSkillForGuide={handleSelectSkillForGuide}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/profile"
          element={
            <SuspendedRoute>
              <ProfileView
                profile={context.profile}
                email={userEmail}
                isPreviewMode={isPreviewMode}
                onSaveProfile={handleSaveProfile}
                onDeleteAccount={handleDeleteAccount}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/resumes/builder"
          element={
            <SuspendedRoute>
              <ResumeBuilderView
                profile={context.profile}
                editingResume={editingResume}
                latestResume={context.latestResume}
                onBuildResume={handleBuildResume}
                onDownloadPdf={handleDownloadPdf}
                onOpenAnalysis={handleSelectResumeForAnalysis}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/resumes/upload"
          element={
            <SuspendedRoute>
              <ResumeUploadView
                resumes={context.resumes}
                isPreviewMode={isPreviewMode}
                onUploadFile={handleUploadFile}
                onEditResume={(res) => {
                  setEditingResume(res);
                  navigate(getRoutePath('resume-builder'));
                }}
                onAnalyzeResume={handleSelectResumeForAnalysis}
                onDownloadPdf={handleDownloadPdf}
                onDeleteResume={handleDeleteResume}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/resumes/analysis"
          element={
            <SuspendedRoute>
              <ResumeAnalysisView
                resumes={context.resumes}
                selectedResumeId={selectedAnalysisResumeId}
                analysis={selectedAnalysis}
                analysisHistory={analysisHistory}
                defaultTargetRole={context.profile?.targetRole || ''}
                onSelectResume={handleSelectResumeForAnalysis}
                onRunAnalysis={handleRunAnalysis}
                onUpdateResumeContent={handleUpdateResumeContent}
                onDownloadResumePdf={handleDownloadPdf}
                onEditResume={(res) => {
                  setEditingResume(res);
                  navigate(getRoutePath('resume-builder'));
                }}
                onDownloadReport={handleDownloadCareerReport}
                onGoToSkillGap={() => navigateToRoute('skill-gap')}
                onGoToBuilder={() => navigateToRoute('resume-builder')}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/skill-gap"
          element={
            <SuspendedRoute>
              <SkillGapView
                skillGap={context.latestSkillGap}
                defaultTargetRole={context.profile?.targetRole || ''}
                onRunSkillGap={handleRunSkillGap}
                onGenerateRoadmap={handleGenerateRoadmap}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/roadmap"
          element={
            <SuspendedRoute>
              <RoadmapView
                roadmap={context.activeRoadmap}
                onGenerateRoadmap={handleGenerateRoadmap}
                onUpdateItemStatus={handleUpdateRoadmapItem}
                onOpenCareerGuide={() => navigateToRoute('career-guide')}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/career-guide"
          element={
            <SuspendedRoute>
              <CareerGuideView
                messages={chatMessages}
                context={context}
                historyLoading={chatHistoryLoading}
                historyError={chatHistoryError}
                initialPrompt={careerGuideInitialPrompt}
                onSendMessage={handleSendChat}
                onClearChat={handleClearChat}
                onRetryHistory={retryChatHistory}
                onConsumedInitialPrompt={() => setCareerGuideInitialPrompt(null)}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/companies/matches"
          element={
            <SuspendedRoute>
              <CompanySuggestionsView
                suggestions={context.companySuggestions}
                targetRole={context.latestSkillGap?.targetRole || context.profile?.targetRole || ''}
                candidateSkills={[
                  ...(context.profile?.skills ?? []),
                  ...(context.latestResume?.content.skills ?? []),
                ]}
                onGenerateSuggestions={handleGenerateCompanySuggestions}
                onOpenDirectory={() => navigateToRoute('company-directory')}
              />
            </SuspendedRoute>
          }
        />

        <Route
          path="/companies/directory"
          element={
            <SuspendedRoute>
              <CompanyDirectoryView
                companies={companies}
                loading={companiesLoading}
                loadError={companiesError}
                onRetryLoad={() => {
                  void loadCompanies();
                }}
                candidateSkills={[
                  ...(context.profile?.skills ?? []),
                  ...(context.latestResume?.content.skills ?? []),
                ]}
                targetRole={context.latestSkillGap?.targetRole || context.profile?.targetRole || ''}
                onAddCustomCompany={handleAddCustomCompany}
                onDeleteCustomCompany={handleDeleteCustomCompany}
              />
            </SuspendedRoute>
          }
        />
      </Route>

      <Route
        path="*"
        element={
          <SuspendedRoute>
            <NotFoundView
              onGoToDashboard={() => {
                if (!isInWorkspace) enterPreviewMode();
                navigate('/dashboard');
              }}
              onBackToHome={() => navigate('/')}
            />
          </SuspendedRoute>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <CareerAppInner />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
