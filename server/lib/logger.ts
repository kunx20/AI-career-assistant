import { getPerformanceRequestId } from './performance-diagnostics.ts';

export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEYS = new Set([
  'authorization',
  'apikey',
  'api_key',
  'token',
  'password',
  'secret',
  'cookie',
  'key',
  'firebase_token',
  'error',
  'stack',
]);

function redactValue(key: string, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  const lowerKey = key.toLowerCase();
  if (SENSITIVE_KEYS.has(lowerKey) || lowerKey.includes('key') || lowerKey.includes('secret') || lowerKey.includes('token')) {
    return '[REDACTED]';
  }
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      return value.map((item, idx) => redactValue(String(idx), item));
    }
    const sanitized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      sanitized[k] = redactValue(k, v);
    }
    return sanitized;
  }
  return value;
}

function formatLog(level: LogLevel, message: string, context?: Record<string, unknown>): string {
  const requestId = getPerformanceRequestId();
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(requestId ? { requestId } : {}),
    ...(context ? (redactValue('context', context) as Record<string, unknown>) : {}),
  };
  return JSON.stringify(entry);
}

export const logger = {
  info(message: string, context?: Record<string, unknown>) {
    console.log(formatLog('info', message, context));
  },
  warn(message: string, context?: Record<string, unknown>) {
    console.warn(formatLog('warn', message, context));
  },
  error(message: string, context?: Record<string, unknown>) {
    console.error(formatLog('error', message, context));
  },
};
