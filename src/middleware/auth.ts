import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUserWithProfile } from '../db/users.ts';
import { isTransientDbError } from '../lib/db-retry.ts';
import { measurePerformance } from '../../server/lib/performance-diagnostics.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
  };
  isNewUser?: boolean;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await measurePerformance('auth.middleware', async () => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: Please sign in to continue.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Unauthorized: Missing session token.' });
      return;
    }

    let decoded: DecodedIdToken;
    try {
      decoded = await measurePerformance('auth.firebase_verify', () =>
        adminAuth.verifyIdToken(token)
      );
      req.firebaseUser = decoded;
    } catch (error) {
      console.error('Firebase token verification failed:', error);
      res.status(401).json({ error: 'Unauthorized: Invalid or expired sign-in session.' });
      return;
    }

    try {
      const email = decoded.email || `${decoded.uid}@user.local`;
      const { user, isNew } = await measurePerformance('auth.account_resolve', () =>
        getOrCreateUserWithProfile(decoded.uid, email, decoded.name)
      );
      req.dbUser = user;
      req.isNewUser = isNew;
      next();
    } catch (error) {
      console.error('User account sync failed after valid Firebase auth:', error);
      const status = isTransientDbError(error) ? 503 : 500;
      res.status(status).json({
        error:
          status === 503
            ? 'Your workspace is temporarily reconnecting. Please try again in a moment.'
            : 'Unable to sync your workspace account right now. Please try again.',
      });
    }
  });
};
