const configuredApiOrigin = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

// No desenvolvimento, as chamadas passam pelo proxy do Vite para evitar configuração de CORS.
const apiBaseUrl = import.meta.env.DEV ? '/api' : `${configuredApiOrigin}/api`;

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const normalizedPath = path.replace(/^\/+/, '');
  const response = await fetch(`${apiBaseUrl}/${normalizedPath}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new ApiError(`A API respondeu com HTTP ${response.status}.`, response.status);
  }

  return response.json() as Promise<T>;
}
