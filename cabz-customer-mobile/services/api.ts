import { API_CONFIG } from '@/config/api';

export class ApiError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export const isAuthHttpError = (error: unknown): boolean => {
  if (error instanceof ApiError) {
    return error.status === 401 || error.status === 403;
  }
  const status = (error as { status?: number })?.status;
  return status === 401 || status === 403;
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: unknown;
  token?: string;
  headers?: Record<string, string>;
  customHeaders?: Record<string, string>;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, headers: reqHeaders, customHeaders } = options;

  const url = `${API_CONFIG.BASE_URL}${endpoint}`;
  const headers: Record<string, string> = {
    ...API_CONFIG.HEADERS,
    ...reqHeaders,
    ...customHeaders,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutMs = API_CONFIG.TIMEOUT_MS || 20000;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const parsed = data as { message?: string; code?: string };
      const errorMsg = parsed.message || `Request failed with status ${response.status}`;
      throw new ApiError(errorMsg, response.status, parsed.code);
    }

    return data as T;
  } catch (error: unknown) {
    console.warn(`[apiClient] Error on ${url}:`, error);
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error) {
      const msgLower = (error.message || '').toLowerCase();
      const isCancelledError =
        error.name === 'AbortError' ||
        msgLower.includes('fetch request has been canceled') ||
        msgLower.includes('fetch request has been cancelled') ||
        msgLower.includes('aborted') ||
        msgLower.includes('canceled');

      if (timedOut || isCancelledError) {
        if (timedOut) {
          throw new Error(
            `Connection timed out while contacting CABZ server (${API_CONFIG.BASE_URL}). Please ensure the backend is running and reachable.`
          );
        }
        throw new Error(
          'Network request was interrupted before completion. Please try again.'
        );
      }

      if (
        msgLower.includes('network request failed') ||
        msgLower.includes('failed to fetch') ||
        msgLower.includes('network error')
      ) {
        throw new Error(
          `Unable to reach CABZ server (${API_CONFIG.BASE_URL}). Check Wi-Fi or USB connection and try again.`
        );
      }
      throw error;
    }
    throw new Error('An unknown network error occurred');
  } finally {
    clearTimeout(timeoutId);
  }
}

export const apiRequest = apiClient;
