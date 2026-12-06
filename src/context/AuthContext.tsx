import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { ApiError, apiFetch } from '../lib/api-client';
import { formatFriendlyAuthError } from '../lib/auth-errors';
import {
  AuthSessionController,
  createInitialAuthSession,
  type AccountSyncStatus,
} from '../lib/auth-session-controller';
import {
  clearPreviewStorage,
  readPreviewModeFlag,
  writePreviewModeFlag,
} from '../lib/preview-storage';

interface AccountInitResponse {
  isNew: boolean;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  accountSyncStatus: AccountSyncStatus;
  accountSyncError: string | null;
  isPreviewMode: boolean;
  welcomeMessage: string | null;
  authError: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  signInWithGoogle: () => Promise<boolean>;
  retryAccountSync: () => void;
  enterPreviewMode: () => void;
  logout: () => Promise<void>;
  clearWelcome: () => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState(() =>
    createInitialAuthSession<FirebaseUser, AccountInitResponse>()
  );
  const [welcomeMessage, setWelcomeMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const mountedRef = useRef(false);
  const [isPreviewMode, setIsPreviewMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    const autoStart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (autoStart) {
      writePreviewModeFlag(true);
      return true;
    }
    return readPreviewModeFlag();
  });

  const syncUserAccount = useCallback(async (user: FirebaseUser): Promise<AccountInitResponse> => {
    const attemptInit = async (forceRefresh: boolean) => {
      const token = await user.getIdToken(forceRefresh);
      return apiFetch<AccountInitResponse>('/api/me/init', {
        method: 'POST',
        token,
        retryOnTransient: true,
      });
    };

    try {
      return await attemptInit(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return attemptInit(true);
      }
      throw err;
    }
  }, []);

  const [sessionController] = useState(
    () =>
      new AuthSessionController<FirebaseUser, AccountInitResponse>(syncUserAccount, (next) => {
        if (mountedRef.current) setSession(next);
      })
  );
  const firebaseUser = session.user;
  const authLoading = session.authLoading;
  const accountSyncStatus = session.accountSync.status;
  const accountSyncError =
    session.accountSync.status === 'error'
      ? session.accountSync.error instanceof Error
        ? session.accountSync.error.message
        : 'We could not sync your workspace. Please try again.'
      : null;

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!mountedRef.current) return;
      if (!user) {
        void sessionController.setUser(null);
        return;
      }

      clearPreviewStorage();
      setIsPreviewMode(false);
      void sessionController.setUser(user);
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
      sessionController.dispose();
    };
  }, [sessionController]);

  useEffect(() => {
    if (session.accountSync.status === 'error') {
      console.error('Failed to sync user profile:', session.accountSync.error);
      return;
    }

    if (session.accountSync.status === 'synced') {
      setWelcomeMessage(
        session.accountSync.result.isNew
          ? 'Your account and career profile are ready. Start by building or uploading your resume.'
          : `Signed in as ${session.user?.displayName || session.user?.email}. Your cloud-synced career workspace is ready.`
      );
    }
  }, [session.accountSync, session.user]);

  const getIdToken = useCallback(async (forceRefresh = false) => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken(forceRefresh);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      clearPreviewStorage();
      setIsPreviewMode(false);
      void sessionController.setUser(cred.user);
      return true;
    } catch (err) {
      setAuthError(formatFriendlyAuthError(err));
      return false;
    }
  }, [sessionController]);

  const retryAccountSync = useCallback(() => {
    void sessionController.retry();
  }, [sessionController]);

  const enterPreviewMode = useCallback(() => {
    setAuthError(null);
    writePreviewModeFlag(true);
    setIsPreviewMode(true);
    setWelcomeMessage(
      'Interactive Preview is ready with sample career details. Sign in with Google anytime to save your progress.'
    );
  }, []);

  const logout = useCallback(async () => {
    setWelcomeMessage(null);
    setAuthError(null);
    clearPreviewStorage();
    setIsPreviewMode(false);
    void sessionController.setUser(null);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch (error) {
        if (auth.currentUser) {
          void sessionController.setUser(auth.currentUser);
        }
        throw error;
      }
    }
  }, [sessionController]);

  const clearWelcome = useCallback(() => setWelcomeMessage(null), []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authLoading,
        accountSyncStatus,
        accountSyncError,
        isPreviewMode,
        welcomeMessage,
        authError,
        getIdToken,
        signInWithGoogle,
        retryAccountSync,
        enterPreviewMode,
        logout,
        clearWelcome,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
