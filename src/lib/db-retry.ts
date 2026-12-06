const TRANSIENT_ERROR_CODES = new Set([
  'ENOENT',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (database starting up)
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
]);

const NON_RETRYABLE_SQL_CODES = new Set([
  '28000', // invalid_authorization_specification
  '28P01', // invalid_password
  '42501', // insufficient_privilege
  '42601', // syntax_error
  '42P01', // undefined_table
  '42703', // undefined_column
  '23505', // unique_violation
  '23503', // foreign_key_violation
  '23502', // not_null_violation
  '22P02', // invalid_text_representation
]);

const NON_RETRYABLE_MONGO_CODES = new Set([
  13, // Unauthorized
  18, // AuthenticationFailed
  121, // DocumentValidationFailure
  11000, // DuplicateKey
]);

const TRANSIENT_MONGO_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongoWaitQueueTimeoutError',
]);

const TRANSIENT_MESSAGE_PATTERNS: RegExp[] = [
  /connection terminated unexpectedly/i,
  /connection terminated due to connection timeout/i,
  /client has encountered a connection error/i,
  /the database system is starting up/i,
  /the database system is shutting down/i,
  /connect\s+enoent.*\.s\.pgsql/i,
  /socket hang up/i,
  /read econnreset/i,
  /write epipe/i,
  /topology was destroyed/i,
  /server selection timed out/i,
];

interface ErrorLike {
  name?: unknown;
  code?: unknown;
  errno?: unknown;
  message?: unknown;
  cause?: unknown;
  errorLabels?: unknown;
  hasErrorLabel?: (label: string) => boolean;
}

/**
 * Inspects an error and its causal chain (DrizzleQueryError -> pg Error,
 * or MongoDB driver errors) to determine whether it represents a transient
 * connectivity / replica-set election / scale-to-zero failure safe to retry.
 * Never returns true for authentication, schema, permission, or constraint errors.
 */
export function isTransientDbError(error: unknown): boolean {
  const visited = new Set<unknown>();
  let current: unknown = error;
  let depth = 0;
  let matchedTransient = false;

  while (current && typeof current === 'object' && !visited.has(current) && depth < 6) {
    visited.add(current);
    const err = current as ErrorLike;

    if (typeof err.code === 'number') {
      if (NON_RETRYABLE_MONGO_CODES.has(err.code)) {
        return false;
      }
    }

    if (typeof err.code === 'string') {
      const normalizedCode = err.code.toUpperCase();
      if (NON_RETRYABLE_SQL_CODES.has(normalizedCode)) {
        return false;
      }
      if (TRANSIENT_ERROR_CODES.has(normalizedCode)) {
        matchedTransient = true;
      }
    }

    if (typeof err.name === 'string' && TRANSIENT_MONGO_ERROR_NAMES.has(err.name)) {
      matchedTransient = true;
    }

    if (
      typeof err.hasErrorLabel === 'function' &&
      (err.hasErrorLabel('TransientTransactionError') ||
        err.hasErrorLabel('RetryableWriteError') ||
        err.hasErrorLabel('RetryableError') ||
        err.hasErrorLabel('ResetPool'))
    ) {
      matchedTransient = true;
    }

    if (
      Array.isArray(err.errorLabels) &&
      (err.errorLabels.includes('TransientTransactionError') ||
        err.errorLabels.includes('RetryableWriteError') ||
        err.errorLabels.includes('RetryableError') ||
        err.errorLabels.includes('ResetPool'))
    ) {
      matchedTransient = true;
    }

    if (typeof err.message === 'string') {
      if (TRANSIENT_MESSAGE_PATTERNS.some((pattern) => pattern.test(err.message as string))) {
        matchedTransient = true;
      }
    }

    current = err.cause;
    depth += 1;
  }

  return matchedTransient;
}

export interface TransientRetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  jitterMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Executes a database operation with bounded exponential backoff + jitter
 * (default: max 3 attempts, >= 500ms delay) ONLY on transient connectivity
 * errors such as Cloud SQL Auth Proxy socket cycling or scale-to-zero wake-up.
 */
export async function withTransientDbRetry<T>(
  operation: () => Promise<T>,
  options: TransientRetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.min(Math.max(options.maxAttempts ?? 3, 1), 3);
  const baseDelayMs = Math.max(options.baseDelayMs ?? 600, 500);
  const jitterMs = Math.max(options.jitterMs ?? 200, 0);
  const sleepFn = options.sleep ?? defaultSleep;

  let attempt = 1;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxAttempts || !isTransientDbError(error)) {
        throw error;
      }
      const jitter = jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0;
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      options.onRetry?.(attempt, delayMs, error);
      await sleepFn(delayMs);
      attempt += 1;
    }
  }
}
