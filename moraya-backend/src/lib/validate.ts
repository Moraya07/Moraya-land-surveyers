
import {
  ZodError,
  type ZodType,
  type output,
} from 'zod';

import type { Context } from 'hono';

import { AppError } from './errors';
import type { AppEnv } from '../types/env';

function toFieldErrors(
  error: ZodError,
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key =
      issue.path.length > 0
        ? issue.path.join('.')
        : '_';

    (fieldErrors[key] ??= []).push(issue.message);
  }

  return fieldErrors;
}

export async function parseBody<S extends ZodType>(
  c: Context<AppEnv>,
  schema: S,
): Promise<output<S>> {
  let body: unknown;

  try {
    body = await c.req.json();
  } catch {
    throw AppError.badRequest(
      'Request body must be valid JSON.',
    );
  }

  const result = schema.safeParse(body);

  if (!result.success) {
    throw AppError.validation(
      toFieldErrors(result.error),
    );
  }

  return result.data;
}

export function parseQuery<S extends ZodType>(
  c: Context<AppEnv>,
  schema: S,
): output<S> {
  const rawQuery = c.req.query();

  const query: Record<string, string | undefined> = {};

  for (const [key, value] of Object.entries(rawQuery)) {
    query[key] = value === '' ? undefined : value;
  }

  const result = schema.safeParse(query);

  if (!result.success) {
    throw AppError.validation(
      toFieldErrors(result.error),
    );
  }

  return result.data;
}

export function parseParam(
  c: Context<AppEnv>,
  name: string,
  schema: ZodType<string>,
): string {
  const result = schema.safeParse(
    c.req.param(name),
  );

  if (!result.success) {
    throw AppError.validation(
      toFieldErrors(result.error),
    );
  }

  return result.data;
}
