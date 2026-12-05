import type { ListMeta } from './types';
import { ApiError, apiErrorFromResponse } from './errors';

type QueryValue = string | number | boolean | null | undefined;
type Query = Record<string, QueryValue>;

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

interface RefreshTokenAccessors {
  get: () => string | null;
  set: (token: string) => void;
  clear: () => void;
}

type AuthLostHandler = (message?: string) => void;

const configuredBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
const API_BASE = `${configuredBase.replace(/\/+$/, '')}/api`;

// A production build without VITE_API_BASE_URL would call /api on the static
// host, which answers with the HTML page. Fail early with a clear message.
const API_BASE_MISSING = import.meta.env.PROD && configuredBase === '';
const REQUEST_TIMEOUT_MS = 20_000;

let accessToken: string | null = null;
let authLostHandler: AuthLostHandler | null = null;
let refreshTokenAccessors: RefreshTokenAccessors | null = null;
let refreshPromise: Promise<'ok' | 'rejected' | 'network'> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAuthLostHandler(handler: AuthLostHandler | null): void {
  authLostHandler = handler;
}

export function setRefreshTokenAccessors(
  accessors: RefreshTokenAccessors | null,
): void {
  refreshTokenAccessors = accessors;
}

export function serializeQuery(query?: Query): string {
  if (!query) return '';

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

function isPublicAuthPath(path: string): boolean {
  return (
    path === '/auth/login' ||
    path === '/auth/refresh' ||
    path === '/auth/forgot-password'
  );
}

function makeUrl(path: string, query?: Query): string {
  if (API_BASE_MISSING) {
    throw new ApiError({
      status: 0,
      code: 'CONFIG',
      message:
        'The app is not connected to its server. VITE_API_BASE_URL was not set when this version was built.',
    });
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}${serializeQuery(query)}`;
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return null;

  const contentType = response.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  try {
    return await response.text();
  } catch {
    return null;
  }
}

function unwrapData<T>(payload: unknown): T {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'data' in payload
  ) {
    return (payload as { data: T }).data;
  }

  return payload as T;
}

function isListEnvelope<T>(
  payload: unknown,
): payload is { data: T[]; meta: ListMeta } {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'data' in payload &&
    Array.isArray((payload as { data?: unknown }).data) &&
    'meta' in payload
  );
}

function networkError(): ApiError {
  return new ApiError({
    status: 0,
    code: 'NETWORK',
    message:
      'We could not reach the server. Check your internet and try again.',
  });
}

type RefreshResult = 'ok' | 'rejected' | 'network';

async function refreshAccessToken(): Promise<RefreshResult> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async (): Promise<RefreshResult> => {
    const refreshToken = refreshTokenAccessors?.get();

    if (!refreshToken) return 'rejected';

    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    );

    try {
      const response = await fetch(makeUrl('/auth/refresh'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });

      const payload = await readPayload(response);

      if (!response.ok) {
        // Only a clear rejection ends the session. A server hiccup (5xx)
        // or rate limit should not sign anyone out.
        return response.status === 401 || response.status === 403
          ? 'rejected'
          : 'network';
      }

      const data = unwrapData<RefreshResponse>(payload);

      if (
        !data ||
        typeof data.accessToken !== 'string' ||
        typeof data.refreshToken !== 'string'
      ) {
        return 'rejected';
      }

      setAccessToken(data.accessToken);
      refreshTokenAccessors?.set(data.refreshToken);

      return 'ok';
    } catch {
      return 'network';
    } finally {
      window.clearTimeout(timeout);
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

interface RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  blob?: Blob;
  contentType?: string;
  retry401?: boolean;
  /** Do not show the "please sign in again" notice if the session is gone. */
  silent?: boolean;
}

async function requestPayload(
  path: string,
  options: RequestOptions,
  query?: Query,
): Promise<unknown> {
  const url = makeUrl(path, query);
  const publicAuthRequest = isPublicAuthPath(path);

  const perform = async (): Promise<Response> => {
    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    );

    const headers = new Headers({
      Accept: 'application/json',
    });

    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }

    let body: BodyInit | undefined;

    if (options.blob) {
      body = options.blob;

      if (options.contentType) {
        headers.set('Content-Type', options.contentType);
      } else if (options.blob.type) {
        headers.set('Content-Type', options.blob.type);
      }
    } else if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(options.body);
    }

    try {
      return await fetch(url, {
        method: options.method,
        headers,
        body,
        signal: controller.signal,
      });
    } catch {
      throw networkError();
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const response = await perform();

  if (
    response.status === 401 &&
    !publicAuthRequest &&
    options.retry401 !== false
  ) {
    const refreshed = await refreshAccessToken();

    if (refreshed === 'ok') {
      return requestPayload(
        path,
        { ...options, retry401: false },
        query,
      );
    }

    if (refreshed === 'network') {
      // The session may still be valid; do not sign out over a bad connection.
      throw networkError();
    }

    refreshTokenAccessors?.clear();
    setAccessToken(null);

    if (!options.silent) {
      authLostHandler?.('Please sign in again.');
    }

    throw apiErrorFromResponse(401, {
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Please sign in again.',
      },
    });
  }

  const payload = await readPayload(response);

  if (!response.ok) {
    const error = apiErrorFromResponse(response.status, payload);

    // On the login form the page shows its own banner, so the global
    // "session lost" handler would only add a second, duplicate message.
    if (
      response.status === 403 &&
      error.code === 'ACCOUNT_INACTIVE' &&
      !publicAuthRequest
    ) {
      refreshTokenAccessors?.clear();
      setAccessToken(null);

      authLostHandler?.(
        'This account is not active. Please contact your administrator.',
      );
    }

    throw error;
  }

  // A mis-set API address returns the site's HTML page with status 200.
  if (
    typeof payload === 'string' &&
    payload.trimStart().startsWith('<')
  ) {
    throw new ApiError({
      status: 0,
      code: 'CONFIG',
      message:
        'The server returned a web page instead of data. Check that VITE_API_BASE_URL points to the API.',
    });
  }

  return payload;
}

async function request<T>(
  path: string,
  options: RequestOptions,
  query?: Query,
): Promise<T> {
  return unwrapData<T>(
    await requestPayload(path, options, query),
  );
}

function getFilename(disposition: string | null): string {
  if (!disposition) return 'download';

  const encoded = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(
    disposition,
  )?.[1];

  if (encoded) {
    const cleaned = encoded.trim().replace(/^["']|["']$/g, '');

    try {
      return decodeURIComponent(cleaned);
    } catch {
      return cleaned || 'download';
    }
  }

  const plain = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(
    disposition,
  );

  return (
    plain?.[1] ??
    plain?.[2]?.trim() ??
    'download'
  );
}

async function requestBlob(
  path: string,
  query?: Query,
  retry401 = true,
): Promise<{ blob: Blob; filename: string }> {
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  const headers = new Headers({
    Accept: '*/*',
  });

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;

  try {
    response = await fetch(makeUrl(path, query), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
  } catch {
    throw networkError();
  } finally {
    window.clearTimeout(timeout);
  }

  if (response.status === 401 && retry401 && !isPublicAuthPath(path)) {
    const refreshed = await refreshAccessToken();

    if (refreshed === 'ok') {
      return requestBlob(path, query, false);
    }

    if (refreshed === 'network') {
      throw networkError();
    }

    refreshTokenAccessors?.clear();
    setAccessToken(null);
    authLostHandler?.('Please sign in again.');

    throw apiErrorFromResponse(401, {
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Please sign in again.',
      },
    });
  }

  if (!response.ok) {
    const payload = await readPayload(response);
    const error = apiErrorFromResponse(response.status, payload);

    if (
      response.status === 403 &&
      error.code === 'ACCOUNT_INACTIVE'
    ) {
      refreshTokenAccessors?.clear();
      setAccessToken(null);

      authLostHandler?.(
        'This account is not active. Please contact your administrator.',
      );
    }

    throw error;
  }

  return {
    blob: await response.blob(),
    filename: getFilename(
      response.headers.get('content-disposition'),
    ),
  };
}

export const api = {
  get<T>(path: string, query?: Query): Promise<T> {
    return request<T>(path, { method: 'GET' }, query);
  },

  async getList<T>(
    path: string,
    query?: Query,
  ): Promise<{ data: T[]; meta: ListMeta }> {
    const payload = await requestPayload(
      path,
      { method: 'GET' },
      query,
    );

    if (!isListEnvelope<T>(payload)) {
      throw new ApiError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'The server returned an invalid list response.',
      });
    }

    return payload;
  },

  post<T>(
    path: string,
    body?: unknown,
    options?: { silent?: boolean },
  ): Promise<T> {
    return request<T>(path, {
      method: 'POST',
      body,
      silent: options?.silent,
    });
  },

  put<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: 'PUT', body });
  },

  patch<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: 'PATCH', body });
  },

  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' });
  },

  download(
    path: string,
    query?: Query,
  ): Promise<{ blob: Blob; filename: string }> {
    return requestBlob(path, query);
  },

  uploadBytes<T>(
    method: 'PUT',
    path: string,
    blob: Blob,
  ): Promise<T> {
    return request<T>(path, {
      method,
      blob,
      contentType: blob.type || 'application/octet-stream',
    });
  },
};