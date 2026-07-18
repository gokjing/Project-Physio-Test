'use client';

import { useCallback, useEffect, useState } from 'react';

export type ApiMeta = {
  total?: number;
  page?: number;
  limit?: number;
  pages?: number;
};

export class DashboardApiError extends Error {
  code: string;
  details?: unknown;
  status: number;

  constructor(message: string, code: string, status: number, details?: unknown) {
    super(message);
    this.name = 'DashboardApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

type ApiEnvelope<T> = {
  data?: T;
  meta?: ApiMeta;
  error?: {
    code?: string;
    details?: unknown;
    message?: string;
  };
};

export async function apiRequest<T>(
  path: string,
  init?: RequestInit
): Promise<{ data: T; meta?: ApiMeta }> {
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });
  const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<T>;

  if (!response.ok || payload.error) {
    throw new DashboardApiError(
      payload.error?.message || 'The dashboard request failed.',
      payload.error?.code || 'REQUEST_FAILED',
      response.status,
      payload.error?.details
    );
  }

  return { data: payload.data as T, meta: payload.meta };
}

export function useResource<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [meta, setMeta] = useState<ApiMeta | undefined>();
  const [error, setError] = useState<DashboardApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion(current => current + 1), []);

  useEffect(() => {
    if (!path) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    apiRequest<T>(path, { signal: controller.signal })
      .then(result => {
        setData(result.data);
        setMeta(result.meta);
      })
      .catch(nextError => {
        if (nextError.name !== 'AbortError') {
          setError(normalizeError(nextError));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [path, version]);

  return { data, error, loading, meta, reload, setData };
}

export function normalizeError(error: unknown) {
  if (error instanceof DashboardApiError) {
    return error;
  }

  if (error instanceof Error) {
    return new DashboardApiError(error.message, 'REQUEST_FAILED', 500);
  }

  return new DashboardApiError('The dashboard request failed.', 'REQUEST_FAILED', 500);
}
