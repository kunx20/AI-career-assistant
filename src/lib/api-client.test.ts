import assert from 'node:assert/strict';
import test from 'node:test';
import { apiFetch } from './api-client.ts';

test('retries a transient server failure before succeeding', async (t) => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
      return new Response(JSON.stringify({ error: 'Temporary failure' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ready: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await apiFetch<{ ready: boolean }>('/api/test', {
    retryOnTransient: true,
  });
  assert.deepEqual(result, { ready: true });
  assert.equal(attempts, 2);
});

test('does not retry unauthorized, validation, or rate-limit responses', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  for (const status of [400, 401, 429]) {
    let attempts = 0;
    globalThis.fetch = async () => {
      attempts += 1;
      return new Response(JSON.stringify({ error: `Failure ${status}` }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const expectedMessage =
      status === 429
        ? 'Too many AI requests. Please wait a few minutes and try again.'
        : `Failure ${status}`;
    await assert.rejects(
      apiFetch('/api/test', { retryOnTransient: true }),
      (error: unknown) =>
        error instanceof Error && error.message === expectedMessage
    );
    assert.equal(attempts, 1);
  }
});

test('logs sanitized request timing only when the diagnostic response header exists', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalInfo = console.info;
  const logs: unknown[][] = [];
  t.after(() => {
    globalThis.fetch = originalFetch;
    console.info = originalInfo;
  });

  console.info = (...args: unknown[]) => logs.push(args);
  globalThis.fetch = async (_input, init) =>
    new Response(JSON.stringify({ ready: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.method === 'POST' ? {} : { 'X-Request-ID': 'trace-456' }),
      },
    });

  await apiFetch('/api/diagnostic?token=private');
  await apiFetch('/api/without-diagnostics', { method: 'POST' });

  assert.equal(logs.length, 1);
  assert.deepEqual(logs[0][0], '[perf] api response');
  assert.deepEqual(logs[0][1], {
    requestId: 'trace-456',
    method: 'GET',
    route: '/api/diagnostic',
    status: 200,
    durationMs: (logs[0][1] as { durationMs: number }).durationMs,
  });
  assert.equal(JSON.stringify(logs).includes('private'), false);
});
