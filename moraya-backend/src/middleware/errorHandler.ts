import { HTTPException } from 'hono/http-exception';
import type {
  ErrorHandler,
  NotFoundHandler,
} from 'hono';

import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';

import { AppError } from '../lib/errors';
import type { AppEnv } from '../types/env';

function responseBody(
  c: Parameters<ErrorHandler<AppEnv>>[1],
  error: AppError,
) {
  const payload: {
    error: {
      code: string;
      message: string;
      fieldErrors?: Record<string, string[]>;
      requestId: string;
    };
  } = {
    error: {
      code: error.code,
      message: error.message,
      requestId: c.get('requestId'),
    },
  };

  if (error.fieldErrors) {
    payload.error.fieldErrors = error.fieldErrors;
  }

  return c.json(
    payload,
    error.status as ContentfulStatusCode,
  );
}

export const onError: ErrorHandler<AppEnv> = (
  err,
  c,
) => {
  if (err instanceof AppError) {
    return responseBody(c, err);
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};

    for (const issue of err.issues) {
      const key =
        issue.path.length > 0
          ? issue.path.join('.')
          : '_';

      (fieldErrors[key] ??= []).push(issue.message);
    }

    return responseBody(
      c,
      AppError.validation(fieldErrors),
    );
  }

  if (err instanceof HTTPException) {
    const status = err.status;

    const mapped =
      status === 400
        ? new AppError(
            'BAD_REQUEST',
            400,
            'The request is invalid.',
          )
        : status === 401
          ? AppError.unauthenticated()
          : status === 403
            ? AppError.forbidden()
            : status === 404
              ? new AppError(
                  'NOT_FOUND',
                  404,
                  'Route not found.',
                )
              : status === 409
                ? AppError.conflict(
                    'The request conflicts with the current state.',
                  )
                : status === 413
                  ? AppError.tooLarge()
                  : status === 422
                    ? AppError.validation({})
                    : AppError.internal();

    return responseBody(c, mapped);
  }

  console.error({
    requestId: c.get('requestId'),
    name: err.name,
    message: err.message,
  });

  return responseBody(
    c,
    AppError.internal(),
  );
};

export const notFoundHandler: NotFoundHandler<AppEnv> = (
  c,
) =>
  responseBody(
    c,
    new AppError(
      'NOT_FOUND',
      404,
      'Route not found.',
    ),
  );