import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthSessionController } from './auth-session-controller.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('completes Firebase auth initialization for a signed-out user without account sync', async () => {
  let attempts = 0;
  const controller = new AuthSessionController(async () => {
    attempts += 1;
    return { isNew: false };
  }, () => {});

  assert.equal(controller.getSnapshot().authLoading, true);
  await controller.setUser(null);

  assert.equal(controller.getSnapshot().authLoading, false);
  assert.equal(controller.getSnapshot().user, null);
  assert.equal(attempts, 0);
});

test('publishes the authenticated user before delayed account initialization completes', async () => {
  const initialization = deferred<{ isNew: boolean }>();
  const controller = new AuthSessionController(
    async () => initialization.promise,
    () => {}
  );

  const pending = controller.setUser({ uid: 'firebase-user-1' });
  const snapshot = controller.getSnapshot();

  assert.equal(snapshot.authLoading, false);
  assert.equal(snapshot.user?.uid, 'firebase-user-1');
  assert.equal(snapshot.accountSync.status, 'syncing');

  initialization.resolve({ isNew: true });
  await pending;
  assert.equal(controller.getSnapshot().accountSync.status, 'synced');
});

test('reports synchronization failure and retries only after an explicit request', async () => {
  let attempts = 0;
  const controller = new AuthSessionController(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('Temporary service failure');
    return { isNew: false };
  }, () => {});

  await controller.setUser({ uid: 'firebase-user-2' });
  assert.equal(controller.getSnapshot().accountSync.status, 'error');
  await controller.setUser({ uid: 'firebase-user-2' });
  assert.equal(attempts, 1);

  await controller.retry();
  assert.equal(attempts, 2);
  assert.equal(controller.getSnapshot().accountSync.status, 'synced');
});

test('logout during pending initialization prevents stale state from being published', async () => {
  const initialization = deferred<{ isNew: boolean }>();
  const snapshots: string[] = [];
  const controller = new AuthSessionController(
    async () => initialization.promise,
    (snapshot) => snapshots.push(snapshot.accountSync.status)
  );

  const pending = controller.setUser({ uid: 'firebase-user-3' });
  await controller.setUser(null);
  const snapshotsAfterLogout = snapshots.length;

  initialization.resolve({ isNew: true });
  await pending;

  assert.equal(controller.getSnapshot().user, null);
  assert.equal(controller.getSnapshot().accountSync.status, 'idle');
  assert.equal(snapshots.length, snapshotsAfterLogout);
});

test('coalesces duplicate Firebase auth callbacks into one initialization request', async () => {
  const initialization = deferred<{ isNew: boolean }>();
  let attempts = 0;
  const controller = new AuthSessionController(
    async () => {
      attempts += 1;
      return initialization.promise;
    },
    () => {}
  );

  const first = controller.setUser({ uid: 'firebase-user-4' });
  const second = controller.setUser({ uid: 'firebase-user-4' });
  await Promise.resolve();
  assert.equal(attempts, 1);

  initialization.resolve({ isNew: false });
  await Promise.all([first, second]);
  assert.equal(attempts, 1);
});

test('does not publish an in-flight result after the controller is disposed', async () => {
  const initialization = deferred<{ isNew: boolean }>();
  const snapshots: string[] = [];
  const controller = new AuthSessionController(
    async () => initialization.promise,
    (snapshot) => snapshots.push(snapshot.accountSync.status)
  );

  const pending = controller.setUser({ uid: 'firebase-user-5' });
  controller.dispose();
  const snapshotsAtDispose = snapshots.length;
  initialization.resolve({ isNew: false });
  await pending;

  assert.equal(snapshots.length, snapshotsAtDispose);
  assert.equal(controller.getSnapshot().accountSync.status, 'syncing');
});
