import type { AccountSyncStatus } from './auth-session-controller.ts';

export type WorkspaceAvailability = 'loading' | 'ready' | 'error';

export function resolveWorkspaceAvailability(input: {
  userId: string | null;
  isPreviewMode: boolean;
  accountSyncStatus: AccountSyncStatus;
  contextUserId: string | null;
  contextErrorUserId: string | null;
}): WorkspaceAvailability {
  if (input.isPreviewMode) return 'ready';
  if (!input.userId) return 'loading';
  if (input.accountSyncStatus === 'error') return 'error';
  if (input.accountSyncStatus !== 'synced') return 'loading';
  if (input.contextUserId === input.userId) return 'ready';
  return input.contextErrorUserId === input.userId ? 'error' : 'loading';
}
