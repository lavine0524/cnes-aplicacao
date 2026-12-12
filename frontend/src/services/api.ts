const configuredApiOrigin = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

// No desenvolvimento, as chamadas passam pelo proxy do Vite para evitar configuração de CORS.
const apiBaseUrl = import.meta.env.DEV ? '/api' : `${configuredApiOrigin}/api`;

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly field?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiRequest<T>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  body?: unknown,
  signal?: AbortSignal,
  accessToken?: string,
): Promise<T> {
  const normalizedPath = path.replace(/^\/+/, '');
  const response = await fetch(`${apiBaseUrl}/${normalizedPath}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal,
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errorPayload = typeof payload === 'object' && payload !== null
      ? payload as { error?: unknown; field?: unknown }
      : undefined;
    const message = typeof errorPayload?.error === 'string'
      ? errorPayload.error
      : `A API respondeu com HTTP ${response.status}.`;
    const field = typeof errorPayload?.field === 'string' ? errorPayload.field : undefined;
    throw new ApiError(message, response.status, field);
  }

  return payload as T;
}

export function apiGet<T>(path: string, signal?: AbortSignal, accessToken?: string): Promise<T> {
  return apiRequest<T>(path, 'GET', undefined, signal, accessToken);
}

export function apiPost<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
  return apiRequest<T>(path, 'POST', body, undefined, accessToken);
}

export function apiPut<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
  return apiRequest<T>(path, 'PUT', body, undefined, accessToken);
}

export function apiDelete<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
  return apiRequest<T>(path, 'DELETE', body, undefined, accessToken);
}
