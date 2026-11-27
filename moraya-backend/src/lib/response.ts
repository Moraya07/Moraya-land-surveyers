import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from '../types/env';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function ok<T>(
  c: Context<AppEnv>,
  data: T,
  status = 200,
) {
  return c.json(
    { data },
    status as ContentfulStatusCode,
  );
}

export function created<T>(
  c: Context<AppEnv>,
  data: T,
) {
  return c.json({ data }, 201);
}

export function list<T>(
  c: Context<AppEnv>,
  rows: T[],
  pageMeta: PageMeta,
  extraMeta: Record<string, unknown> = {},
) {
  return c.json({
    data: rows,
    meta: {
      ...pageMeta,
      ...extraMeta,
    },
  });
}

export function noContentData(c: Context<AppEnv>) {
  return c.json({ data: null });
}