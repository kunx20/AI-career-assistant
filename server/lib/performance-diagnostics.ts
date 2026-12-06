import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';

export interface PerformanceRequestContext {
  requestId: string;
  enabled: boolean;
}

const requestContext = new AsyncLocalStorage<PerformanceRequestContext>();

function logPerformanceEvent(
  context: PerformanceRequestContext,
  message: string,
  fields: Record<string, unknown>
): void {
  if (!context.enabled) return;
  console.info(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      message,
      requestId: context.requestId,
      ...fields,
    })
  );
}

export function isPerformanceDiagnosticsEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.PERF_DIAGNOSTICS === 'true';
}

export function withPerformanceRequest<T>(
  context: PerformanceRequestContext,
  operation: () => T
): T {
  return requestContext.run(context, operation);
}

export function getPerformanceRequestId(): string | null {
  const context = requestContext.getStore();
  return context?.enabled ? context.requestId : null;
}

export function logApiRequestPerformance(
  context: PerformanceRequestContext,
  fields: {
    method: string;
    route: string;
    status: number;
    durationMs: number;
  }
): void {
  logPerformanceEvent(context, 'api.performance', fields);
}

export async function measurePerformance<T>(
  stage: string,
  operation: () => PromiseLike<T>
): Promise<T> {
  const context = requestContext.getStore();
  if (!context?.enabled) return operation();

  const startedAt = performance.now();
  try {
    const result = await operation();
    logPerformanceEvent(context, 'api.performance.stage', {
      stage,
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
      outcome: 'success',
    });
    return result;
  } catch (error) {
    logPerformanceEvent(context, 'api.performance.stage', {
      stage,
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
      outcome: 'error',
    });
    throw error;
  }
}

export function measureSyncPerformance<T>(stage: string, operation: () => T): T {
  const context = requestContext.getStore();
  if (!context?.enabled) return operation();

  const startedAt = performance.now();
  try {
    const result = operation();
    logPerformanceEvent(context, 'api.performance.stage', {
      stage,
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
      outcome: 'success',
    });
    return result;
  } catch (error) {
    logPerformanceEvent(context, 'api.performance.stage', {
      stage,
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
      outcome: 'error',
    });
    throw error;
  }
}
