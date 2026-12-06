export class ApiError extends Error {
  status: number;
  isRateLimited: boolean;
  isTransient: boolean;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isRateLimited = status === 429;
    this.isTransient = status === 502 || status === 503 || status === 504;
  }
}

function startRequestTimer(): number | null {
  return typeof performance !== 'undefined' ? performance.now() : null;
}

function logCorrelatedResponse(
  response: Response,
  startedAt: number | null,
  path: string,
  method: string
): void {
  const requestId = response.headers.get('x-request-id');
  if (!requestId || startedAt === null) return;

  console.info('[perf] api response', {
    requestId,
    method,
    route: path.split('?')[0],
    status: response.status,
    durationMs: Number((performance.now() - startedAt).toFixed(2)),
  });
}

async function executeApiFetch<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    formData?: FormData;
  }
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let payload: BodyInit | undefined;
  if (options.formData) {
    payload = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(options.body);
  }

  const startedAt = startRequestTimer();
  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: payload,
    });
  } catch {
    throw new ApiError('Network connection error. Please check your connection.', 503);
  }

  let responseText = '';
  try {
    responseText = await res.text();
  } catch {
    // ignore
  }
  logCorrelatedResponse(res, startedAt, path, options.method || 'GET');

  let json: any = null;
  try {
    json = responseText ? JSON.parse(responseText) : {};
  } catch {
    if (
      responseText.trim().toLowerCase().startsWith('<!doctype') ||
      responseText.trim().toLowerCase().startsWith('<html')
    ) {
      throw new ApiError(
        'Backend server is starting or unreachable. Please refresh in a moment.',
        503
      );
    }
    throw new ApiError(`Invalid server response (${res.status})`, res.status);
  }

  if (!res.ok) {
    const errMessage =
      res.status === 429
        ? 'Too many AI requests. Please wait a few minutes and try again.'
        : json.error || json.message || `Request failed (${res.status})`;
    throw new ApiError(errMessage, res.status);
  }

  return json as T;
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    formData?: FormData;
    retryOnTransient?: boolean;
  } = {}
): Promise<T> {
  const maxAttempts = options.retryOnTransient ? 4 : 1;
  let attempt = 1;
  while (true) {
    try {
      return await executeApiFetch<T>(path, options);
    } catch (err) {
      if (attempt < maxAttempts && err instanceof ApiError && err.isTransient) {
        const delayMs = attempt * 1000;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        attempt += 1;
        continue;
      }
      throw err;
    }
  }
}

export async function downloadPdfBlob(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    token?: string | null;
    body?: unknown;
    filename: string;
  }
) {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const startedAt = startRequestTimer();
  const res = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    let errMessage = `PDF download failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errMessage = json.error;
    } catch {
      // ignore
    }
    logCorrelatedResponse(res, startedAt, path, options.method || 'GET');
    throw new ApiError(errMessage, res.status);
  }

  const blob = await res.blob();
  logCorrelatedResponse(res, startedAt, path, options.method || 'GET');
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = options.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
