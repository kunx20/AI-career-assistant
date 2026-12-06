import assert from 'node:assert/strict';
import test from 'node:test';
import { RequestCache } from './request-cache.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('coalesces concurrent requests and reuses successful results', async () => {
  const cache = new RequestCache<string[]>();
  const response = deferred<string[]>();
  let requests = 0;
  const fetcher = () => {
    requests += 1;
    return response.promise;
  };

  const first = cache.load('user-1', fetcher);
  const second = cache.load('user-1', fetcher);
  await Promise.resolve();
  assert.equal(requests, 1);

  response.resolve(['message']);
  assert.deepEqual(await first, ['message']);
  assert.deepEqual(await second, ['message']);
  assert.deepEqual(await cache.load('user-1', fetcher), ['message']);
  assert.equal(requests, 1);
});

test('allows retry after a failed request', async () => {
  const cache = new RequestCache<string[]>();
  let requests = 0;

  await assert.rejects(
    cache.load('user-1', async () => {
      requests += 1;
      throw new Error('Temporary failure');
    }),
    /Temporary failure/
  );

  assert.deepEqual(
    await cache.load('user-1', async () => {
      requests += 1;
      return ['recovered'];
    }),
    ['recovered']
  );
  assert.equal(requests, 2);
});

test('does not cache a request result after its cache is cleared', async () => {
  const cache = new RequestCache<string[]>();
  const response = deferred<string[]>();
  const version = cache.version;
  const pending = cache.load('user-1', () => response.promise);

  cache.clear();
  response.resolve(['stale']);
  await pending;

  assert.equal(cache.isCurrent(version), false);
  assert.equal(cache.has('user-1'), false);
});
