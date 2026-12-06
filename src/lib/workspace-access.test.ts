import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveWorkspaceAvailability } from './workspace-access.ts';

const authenticatedWorkspace = {
  userId: 'firebase-user-1',
  isPreviewMode: false,
  accountSyncStatus: 'synced' as const,
  contextUserId: null,
  contextErrorUserId: null,
};

test('keeps authenticated workspace content unavailable until the matching user context loads', () => {
  assert.equal(
    resolveWorkspaceAvailability(authenticatedWorkspace),
    'loading'
  );
  assert.equal(
    resolveWorkspaceAvailability({
      ...authenticatedWorkspace,
      contextUserId: 'another-user',
    }),
    'loading'
  );
  assert.equal(
    resolveWorkspaceAvailability({
      ...authenticatedWorkspace,
      contextUserId: 'firebase-user-1',
    }),
    'ready'
  );
});

test('shows synchronization and context failures instead of rendering empty user data', () => {
  assert.equal(
    resolveWorkspaceAvailability({
      ...authenticatedWorkspace,
      accountSyncStatus: 'error',
    }),
    'error'
  );
  assert.equal(
    resolveWorkspaceAvailability({
      ...authenticatedWorkspace,
      contextErrorUserId: 'firebase-user-1',
    }),
    'error'
  );
});

test('allows local preview workspace without a Firebase user', () => {
  assert.equal(
    resolveWorkspaceAvailability({
      userId: null,
      isPreviewMode: true,
      accountSyncStatus: 'idle',
      contextUserId: null,
      contextErrorUserId: null,
    }),
    'ready'
  );
});
