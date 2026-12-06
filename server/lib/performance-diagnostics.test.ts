import assert from 'node:assert/strict';
import test from 'node:test';
import { logger } from './logger.ts';
import {
  getPerformanceRequestId,
  isPerformanceDiagnosticsEnabled,
  measurePerformance,
  measureSyncPerformance,
  withPerformanceRequest,
} from './performance-diagnostics.ts';

test('detailed diagnostics require the explicit development flag', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalDiagnostics = process.env.PERF_DIAGNOSTICS;

  try {
    process.env.NODE_ENV = 'development';
    process.env.PERF_DIAGNOSTICS = 'true';
    assert.equal(isPerformanceDiagnosticsEnabled(), true);

    process.env.NODE_ENV = 'production';
    assert.equal(isPerformanceDiagnosticsEnabled(), false);

    process.env.NODE_ENV = 'development';
    process.env.PERF_DIAGNOSTICS = 'false';
    assert.equal(isPerformanceDiagnosticsEnabled(), false);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalDiagnostics === undefined) delete process.env.PERF_DIAGNOSTICS;
    else process.env.PERF_DIAGNOSTICS = originalDiagnostics;
  }
});

test('diagnostic stages stay silent when the request context is disabled', async () => {
  const originalInfo = console.info;
  const logged: string[] = [];
  console.info = (...args: unknown[]) => logged.push(args.join(' '));

  try {
    const result = await withPerformanceRequest(
      { requestId: 'disabled-request', enabled: false },
      async () => {
        await measurePerformance('test.stage', async () => 'private-result');
        return measureSyncPerformance('test.validation', () => true);
      }
    );

    assert.equal(result, true);
    assert.deepEqual(logged, []);
    assert.equal(getPerformanceRequestId(), null);
  } finally {
    console.info = originalInfo;
  }
});

test('stage and application logs correlate by request ID without recording operation values', async () => {
  const originalInfo = console.info;
  const originalLog = console.log;
  const logged: string[] = [];
  console.info = (...args: unknown[]) => logged.push(args.join(' '));
  console.log = (...args: unknown[]) => logged.push(args.join(' '));

  try {
    await withPerformanceRequest(
      { requestId: 'trace-123', enabled: true },
      async () => {
        await measurePerformance('resume.analysis.ai_generation', async () => ({
          resumeText: 'private resume content',
        }));
        logger.info('AI generation succeeded', { provider: 'gemini', latencyMs: 42 });
      }
    );

    const stage = JSON.parse(logged[0]);
    assert.equal(stage.requestId, 'trace-123');
    assert.equal(stage.stage, 'resume.analysis.ai_generation');
    assert.equal(stage.outcome, 'success');
    assert.equal(typeof stage.durationMs, 'number');
    assert.equal(logged[1].includes('trace-123'), true);
    assert.equal(logged.join('\n').includes('private resume content'), false);
  } finally {
    console.info = originalInfo;
    console.log = originalLog;
  }
});

test('structured error logs redact sensitive context fields and raw errors', () => {
  const originalError = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => logged.push(args.join(' '));

  try {
    logger.error('Request failed', {
      authorization: 'Bearer sensitive-token',
      token: 'sensitive-token',
      apiKey: 'sensitive-api-key',
      password: 'sensitive-password',
      secret: 'sensitive-secret',
      cookie: 'sensitive-cookie',
      error: new Error('sensitive upstream response'),
      stack: 'sensitive stack trace',
    });

    assert.ok(!logged[0].includes('sensitive-'));
    assert.equal((logged[0].match(/\[REDACTED\]/g) || []).length, 8);
  } finally {
    console.error = originalError;
  }
});

test('failed stages are timed, correlated, and rethrow the original error', async () => {
  const originalInfo = console.info;
  const logged: string[] = [];
  console.info = (...args: unknown[]) => logged.push(args.join(' '));
  const failure = new Error('test failure');

  try {
    await assert.rejects(
      withPerformanceRequest(
        { requestId: 'failed-request', enabled: true },
        () => measurePerformance('test.database_read', async () => {
          throw failure;
        })
      ),
      (error: unknown) => error === failure
    );

    const stage = JSON.parse(logged[0]);
    assert.equal(stage.requestId, 'failed-request');
    assert.equal(stage.outcome, 'error');
    assert.equal(logged[0].includes('test failure'), false);
  } finally {
    console.info = originalInfo;
  }
});
