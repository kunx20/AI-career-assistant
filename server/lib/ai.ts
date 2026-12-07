import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { z } from 'zod';
import { normalizeWeakSections } from '../../src/lib/schemas.ts';
import { logger } from './logger.ts';
import { measurePerformance } from './performance-diagnostics.ts';

export type AiProviderName = 'gemini' | 'groq';

export interface AiProviderTarget {
  provider: AiProviderName;
  model: string;
}

export interface AiTextResult {
  text: string;
  provider: AiProviderName;
  modelName: string;
}

export interface AiStructuredResult<T> {
  data: T;
  provider: AiProviderName;
  modelName: string;
}

export interface AiTelemetryMetrics {
  totalCalls: number;
  successCount: number;
  failoverCount: number;
  retryCount: number;
  errorsCount: number;
  lastCallAt: string | null;
  avgLatencyMs: number;
}

const aiTelemetry: {
  totalCalls: number;
  successCount: number;
  failoverCount: number;
  retryCount: number;
  errorsCount: number;
  lastCallAt: string | null;
  latencies: number[];
} = {
  totalCalls: 0,
  successCount: 0,
  failoverCount: 0,
  retryCount: 0,
  errorsCount: 0,
  lastCallAt: null,
  latencies: [],
};

export function recordAiTelemetry(params: {
  success: boolean;
  failover: boolean;
  retry: boolean;
  latencyMs: number;
}) {
  aiTelemetry.totalCalls++;
  aiTelemetry.lastCallAt = new Date().toISOString();
  if (params.success) aiTelemetry.successCount++;
  else aiTelemetry.errorsCount++;
  if (params.failover) aiTelemetry.failoverCount++;
  if (params.retry) aiTelemetry.retryCount++;
  aiTelemetry.latencies.push(params.latencyMs);
  if (aiTelemetry.latencies.length > 50) {
    aiTelemetry.latencies.shift();
  }
}

export function getAiTelemetrySummary(): AiTelemetryMetrics {
  const sum = aiTelemetry.latencies.reduce((a, b) => a + b, 0);
  const avg = aiTelemetry.latencies.length > 0 ? Math.round(sum / aiTelemetry.latencies.length) : 0;
  return {
    totalCalls: aiTelemetry.totalCalls,
    successCount: aiTelemetry.successCount,
    failoverCount: aiTelemetry.failoverCount,
    retryCount: aiTelemetry.retryCount,
    errorsCount: aiTelemetry.errorsCount,
    lastCallAt: aiTelemetry.lastCallAt,
    avgLatencyMs: avg,
  };
}

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_GROQ_MODEL = 'llama-3.1-8b-instant';
const AI_TIMEOUT_MS = 45_000;
const GEMINI_RETRY_DELAY_MS = 1_500;

export class AiProviderError extends Error {
  statusCode?: number;
  isTimeout: boolean;
  provider: AiProviderName;

  constructor(params: {
    message: string;
    provider: AiProviderName;
    statusCode?: number;
    isTimeout?: boolean;
  }) {
    super(params.message);
    this.name = 'AiProviderError';
    this.provider = params.provider;
    this.statusCode = params.statusCode;
    this.isTimeout = Boolean(params.isTimeout);
  }
}

export function parseProviderName(raw: string | undefined): AiProviderName | null {
  const normalized = (raw || '').trim().toLowerCase();
  if (normalized === 'gemini' || normalized === 'groq') {
    return normalized;
  }
  return null;
}

export function getPrimaryProvider(env: NodeJS.ProcessEnv = process.env): AiProviderName {
  return parseProviderName(env.AI_PROVIDER) ?? 'gemini';
}

export function getDefaultModelForProvider(
  provider: AiProviderName,
  env: NodeJS.ProcessEnv = process.env
): string {
  if (provider === 'groq') return env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
  return env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getActiveModelName(env: NodeJS.ProcessEnv = process.env): string {
  const provider = getPrimaryProvider(env);
  return getDefaultModelForProvider(provider, env);
}

export function isProviderConfigured(
  provider: AiProviderName,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (provider === 'gemini') return Boolean(env.GEMINI_API_KEY?.trim());
  if (provider === 'groq') return Boolean(env.GROQ_API_KEY?.trim());
  return false;
}

export function getFallbackProviderConfig(
  env: NodeJS.ProcessEnv = process.env
): AiProviderTarget | null {
  const primary = getPrimaryProvider(env);
  const fallback = parseProviderName(env.AI_FALLBACK_PROVIDER) ?? (primary === 'gemini' ? 'groq' : null);
  if (!fallback || fallback === primary) return null;
  if (!isProviderConfigured(fallback, env)) return null;

  const model = getDefaultModelForProvider(fallback, env);
  return { provider: fallback, model };
}

export function isFailoverEligibleError(error: unknown): {
  eligible: boolean;
  reason: string;
} {
  if (error instanceof AiProviderError) {
    if (error.isTimeout) return { eligible: true, reason: 'timeout' };
    if (error.statusCode === 429) return { eligible: true, reason: '429' };
    if (typeof error.statusCode === 'number' && error.statusCode >= 500 && error.statusCode < 600) {
      return { eligible: true, reason: String(error.statusCode) };
    }
    return { eligible: false, reason: error.statusCode ? String(error.statusCode) : 'client-error' };
  }

  if (error && typeof error === 'object') {
    const errObj = error as {
      status?: unknown;
      statusCode?: unknown;
      code?: unknown;
      name?: unknown;
      message?: unknown;
    };
    const numericStatus =
      typeof errObj.status === 'number'
        ? errObj.status
        : typeof errObj.statusCode === 'number'
          ? errObj.statusCode
          : undefined;

    if (numericStatus === 429) return { eligible: true, reason: '429' };
    if (typeof numericStatus === 'number' && numericStatus >= 500 && numericStatus < 600) {
      return { eligible: true, reason: String(numericStatus) };
    }

    const name = typeof errObj.name === 'string' ? errObj.name : '';
    const code = typeof errObj.code === 'string' ? errObj.code : '';
    const msg = typeof errObj.message === 'string' ? errObj.message : '';

    if (
      name === 'AbortError' ||
      name === 'TimeoutError' ||
      code === 'ETIMEDOUT' ||
      code === 'ECONNRESET' ||
      /\btimeout\b|timed out/i.test(msg)
    ) {
      return { eligible: true, reason: 'timeout' };
    }

    const statusMatch = msg.match(/\b(429|500|502|503|504)\b/);
    if (statusMatch) {
      return { eligible: true, reason: statusMatch[1] };
    }
    if (/RESOURCE_EXHAUSTED|RATE_LIMIT/i.test(msg)) {
      return { eligible: true, reason: '429' };
    }
  }

  return { eligible: false, reason: 'non-retryable' };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getHttpStatus(error: unknown): number | undefined {
  if (error instanceof AiProviderError) return error.statusCode;
  if (!isRecord(error)) return undefined;

  const response = isRecord(error.response) ? error.response : {};
  const status = error.status || response.status || error.statusCode;
  if (typeof status === 'number') return status;
  return typeof status === 'string' && /^\d{3}$/.test(status) ? Number(status) : undefined;
}

function sanitizeErrorMessage(message: string): string {
  const configuredApiKeys = [process.env.GEMINI_API_KEY, process.env.GROQ_API_KEY].filter(
    (key): key is string => Boolean(key)
  );
  let safeMessage = message;
  for (const apiKey of configuredApiKeys) {
    safeMessage = safeMessage.split(apiKey).join('[REDACTED]');
  }

  return safeMessage
    .replace(/\b(headers?|requestHeaders)\s*[:=]\s*[^\r\n]*/gi, '[REDACTED]')
    .replace(/\b(Bearer\s+)[^\s,;"']+/gi, '$1[REDACTED]')
    .replace(
      /\b(authorization|proxy-authorization|x-api-key|api[_-]?key)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
      '[REDACTED]'
    )
    .replace(/\b(?:gsk|sk)[_-][A-Za-z0-9_-]{8,}\b/gi, '[REDACTED]');
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AiProviderError({
      message: 'GEMINI_API_KEY is not configured in server secrets.',
      provider: 'gemini',
    });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'ai-career-assistant',
      },
    },
  });
}

async function callGroqCompatible(params: {
  url: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  expectJson: boolean;
}): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.apiKey}`,
  };

  const body: Record<string, unknown> = {
    model: params.model,
    max_tokens: 4096,
    messages: [
      { role: 'system', content: params.systemInstruction },
      { role: 'user', content: params.userPrompt },
    ],
  };
  if (params.expectJson) {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(params.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort = err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
    throw new AiProviderError({
      message: isAbort ? 'Groq request timed out.' : 'Groq network request failed.',
      provider: 'groq',
      isTimeout: isAbort,
    });
  } finally {
    clearTimeout(timeoutHandle);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AiProviderError({
      message: `Groq request failed (${res.status}): ${errText.slice(0, 200)}`,
      provider: 'groq',
      statusCode: res.status,
    });
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function invokeProviderTarget(
  target: AiProviderTarget,
  params: {
    systemInstruction: string;
    userPrompt: string;
    expectJson: boolean;
  }
): Promise<string> {
  if (target.provider === 'groq') {
    if (!process.env.GROQ_API_KEY) {
      throw new AiProviderError({
        message: 'GROQ_API_KEY is missing when using Groq fallback provider.',
        provider: 'groq',
      });
    }
    return callGroqCompatible({
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: process.env.GROQ_API_KEY,
      model: target.model,
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      expectJson: params.expectJson,
    });
  }

  // Primary: Gemini via @google/genai server-side with timeout protection
  const ai = getGeminiClient();
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    // Note: GoogleGenAI generateContent call wrapped or executed with timeout promise race if signal isn't direct fetch
    const responsePromise = ai.models.generateContent({
      model: target.model,
      contents: params.userPrompt,
      config: {
        systemInstruction: params.systemInstruction,
        ...(params.expectJson ? { responseMimeType: 'application/json' } : {}),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new AiProviderError({ message: 'Gemini request timed out.', provider: 'gemini', isTimeout: true })), AI_TIMEOUT_MS);
    });

    const response = await Promise.race([responsePromise, timeoutPromise]);
    clearTimeout(timeoutHandle);
    return (response.text ?? '').trim();
  } catch (err) {
    clearTimeout(timeoutHandle);
    const isTimeout = err instanceof AiProviderError && err.isTimeout;
    if (isTimeout) {
      throw new AiProviderError({ message: 'Gemini request timed out.', provider: 'gemini', isTimeout: true });
    }
    throw new AiProviderError({
      message: err instanceof Error ? err.message : 'Gemini generation failed.',
      provider: 'gemini',
      statusCode: getHttpStatus(err),
    });
  }
}

export async function executeWithFailover<T>(params: {
  primary: AiProviderTarget;
  fallback: AiProviderTarget | null;
  run: (target: AiProviderTarget) => Promise<T>;
  logger?: (message: string) => void;
}): Promise<{ result: T; provider: AiProviderName; modelName: string }> {
  const startTime = Date.now();
  let failoverOccurred = false;
  let retryOccurred = false;

  try {
    const result = await measurePerformance(
      `ai.provider.${params.primary.provider}.primary_attempt`,
      () => params.run(params.primary)
    );
    const latency = Date.now() - startTime;
    recordAiTelemetry({ success: true, failover: false, retry: false, latencyMs: latency });
    logger.info('AI generation succeeded', { provider: params.primary.provider, model: params.primary.model, latencyMs: latency });
    return {
      result,
      provider: params.primary.provider,
      modelName: params.primary.model,
    };
  } catch (primaryError) {
    let failureError = primaryError;
    let eligibility = isFailoverEligibleError(primaryError);
    let shouldFailover = eligibility.eligible;
    const primaryStatus = getHttpStatus(primaryError);

    if (
      params.primary.provider === 'gemini' &&
      (primaryStatus === 503 || primaryStatus === 429)
    ) {
      logger.warn('Gemini request failed; retrying once before fallback', {
        statusCode: primaryStatus,
      });
      await new Promise<void>((resolve) => setTimeout(resolve, GEMINI_RETRY_DELAY_MS));

      try {
        const retryResult = await measurePerformance(
          'ai.provider.gemini.retry_attempt',
          () => params.run(params.primary)
        );
        const latency = Date.now() - startTime;
        recordAiTelemetry({ success: true, failover: false, retry: true, latencyMs: latency });
        logger.info('AI generation succeeded after Gemini retry', {
          provider: params.primary.provider,
          model: params.primary.model,
          latencyMs: latency,
        });
        return {
          result: retryResult,
          provider: params.primary.provider,
          modelName: params.primary.model,
        };
      } catch (retryError) {
        failureError = retryError;
        const retryEligibility = isFailoverEligibleError(retryError);
        if (retryEligibility.eligible) eligibility = retryEligibility;
        shouldFailover = true;
      }
    }

    if (!shouldFailover || !params.fallback || params.fallback.provider === params.primary.provider) {
      const latency = Date.now() - startTime;
      recordAiTelemetry({
        success: false,
        failover: false,
        retry: primaryStatus === 503 || primaryStatus === 429,
        latencyMs: latency,
      });
      logger.error('AI generation failed (non-retryable or no fallback)', {
        provider: params.primary.provider,
        reason: eligibility.reason,
        error: failureError instanceof Error ? failureError.message : String(failureError),
      });
      throw failureError;
    }

    const fallback = params.fallback;
    failoverOccurred = true;
    retryOccurred = true;
    const logFn = params.logger ?? ((msg: string) => logger.warn(msg));
    logFn(
      `[AI Failover] Primary provider=${params.primary.provider} failed (reason=${eligibility.reason}). Retrying with fallback provider=${fallback.provider}.`
    );

    try {
      const fallbackResult = await measurePerformance(
        `ai.provider.${fallback.provider}.fallback_attempt`,
        () => params.run(fallback)
      );
      const latency = Date.now() - startTime;
      recordAiTelemetry({ success: true, failover: true, retry: true, latencyMs: latency });
      logger.info('AI generation succeeded via fallback', { provider: fallback.provider, model: fallback.model, latencyMs: latency });
      return {
        result: fallbackResult,
        provider: fallback.provider,
        modelName: fallback.model,
      };
    } catch (fallbackError) {
      const latency = Date.now() - startTime;
      recordAiTelemetry({ success: false, failover: true, retry: true, latencyMs: latency });
      const errorRecord = isRecord(fallbackError) ? fallbackError : {};
      const responseRecord = isRecord(errorRecord.response) ? errorRecord.response : {};
      const nestedErrorRecord = isRecord(errorRecord.error) ? errorRecord.error : {};
      const status = errorRecord.status || responseRecord.status || errorRecord.statusCode;
      const code = errorRecord.code;
      const errorMessage = errorRecord.message || nestedErrorRecord.message;
      const safeStatus =
        typeof status === 'number'
          ? status
          : typeof status === 'string' && /^\d{3}$/.test(status)
            ? status
            : undefined;
      const safeCode =
        typeof code === 'number'
          ? code
          : typeof code === 'string'
            ? sanitizeErrorMessage(code)
            : undefined;

      logger.error('AI fallback generation also failed', {
        provider: params.fallback.provider,
        failureReason: {
          ...(safeStatus !== undefined ? { status: safeStatus } : {}),
          ...(safeCode !== undefined ? { code: safeCode } : {}),
          ...(typeof errorMessage === 'string'
            ? { message: sanitizeErrorMessage(errorMessage) }
            : {}),
        },
      });
      throw fallbackError;
    }
  }
}

export async function generateTextWithMeta(params: {
  systemInstruction: string;
  userPrompt: string;
  expectJson?: boolean;
}): Promise<AiTextResult> {
  const primaryProvider = getPrimaryProvider();
  const primary: AiProviderTarget = {
    provider: primaryProvider,
    model: getDefaultModelForProvider(primaryProvider),
  };
  const fallback = getFallbackProviderConfig();
  const expectJson = Boolean(params.expectJson);

  const outcome = await executeWithFailover({
    primary,
    fallback,
    run: (target) =>
      invokeProviderTarget(target, {
        systemInstruction: params.systemInstruction,
        userPrompt: params.userPrompt,
        expectJson,
      }),
  });

  return {
    text: outcome.result,
    provider: outcome.provider,
    modelName: outcome.modelName,
  };
}

export async function generateText(params: {
  systemInstruction: string;
  userPrompt: string;
  expectJson?: boolean;
}): Promise<string> {
  const outcome = await generateTextWithMeta(params);
  return outcome.text;
}

function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function normalizeAiResponseFields(value: unknown): unknown {
  if (!isRecord(value)) return value;

  const response = { ...value };
  const hasWeakSectionsField = ['weakSections', 'weak_sections', 'sectionsToImprove', 'improvements'].some(
    (key) => Object.prototype.hasOwnProperty.call(response, key)
  );
  if (!hasWeakSectionsField) return value;

  response.weakSections = normalizeWeakSections(response);
  delete response.weak_sections;
  delete response.sectionsToImprove;
  delete response.improvements;
  return response;
}

export async function generateStructuredJsonWithMeta<T>(params: {
  systemInstruction: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  runTarget?: (target: AiProviderTarget, prompt: string) => Promise<string>;
  env?: NodeJS.ProcessEnv;
  logger?: (message: string) => void;
}): Promise<AiStructuredResult<T>> {
  const env = params.env ?? process.env;
  const primaryProvider = getPrimaryProvider(env);
  const primary: AiProviderTarget = {
    provider: primaryProvider,
    model: getDefaultModelForProvider(primaryProvider, env),
  };
  const fallback = getFallbackProviderConfig(env);

  const runValidatedForTarget = async (target: AiProviderTarget): Promise<T> => {
    let lastError = 'Invalid JSON response';
    let prompt = params.userPrompt;

    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = params.runTarget
        ? await params.runTarget(target, prompt)
        : await invokeProviderTarget(target, {
            systemInstruction: params.systemInstruction,
            userPrompt: prompt,
            expectJson: true,
          });

      try {
        const cleaned = stripMarkdownJsonFences(raw);
        const parsed: unknown = JSON.parse(cleaned);
        const validated = params.schema.safeParse(normalizeAiResponseFields(parsed));
        if (validated.success) {
          return validated.data;
        }
        lastError = validated.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ');
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'JSON parse error';
      }

      prompt = `${params.userPrompt}\n\nYour previous reply did not match the required JSON schema (${lastError}). Return ONLY a valid JSON object matching the exact schema keys and types.`;
    }

    throw new Error(`AI returned malformed structured output after retry: ${lastError}`);
  };

  const outcome = await executeWithFailover({
    primary,
    fallback,
    run: runValidatedForTarget,
    logger: params.logger ? (msg) => params.logger!(msg) : undefined,
  });

  return {
    data: outcome.result,
    provider: outcome.provider,
    modelName: outcome.modelName,
  };
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  userPrompt: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  const outcome = await generateStructuredJsonWithMeta(params);
  return outcome.data;
}
