import type {
  FieldValues,
  Path,
  UseFormSetError,
} from 'react-hook-form';
import type { TranslationVars } from '../i18n';

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
    requestId?: string;
  };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string[]>;
  readonly requestId?: string;

  constructor(options: {
    message: string;
    status: number;
    code: string;
    fieldErrors?: Record<string, string[]>;
    requestId?: string;
  }) {
    super(options.message);

    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors;
    this.requestId = options.requestId;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function apiErrorFromResponse(
  status: number,
  payload: unknown,
): ApiError {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload
  ) {
    const envelope = payload as ApiErrorEnvelope;
    const error = envelope.error;

    if (error && typeof error === 'object') {
      return new ApiError({
        status,
        code:
          typeof error.code === 'string'
            ? error.code
            : 'INTERNAL_ERROR',
        message:
          typeof error.message === 'string' &&
          error.message.trim()
            ? error.message
            : 'Something went wrong. Please try again.',
        fieldErrors:
          error.fieldErrors &&
          typeof error.fieldErrors === 'object'
            ? error.fieldErrors
            : undefined,
        requestId:
          typeof error.requestId === 'string'
            ? error.requestId
            : undefined,
      });
    }
  }

  return new ApiError({
    status,
    code: 'INTERNAL_ERROR',
    message: 'Something went wrong. Please try again.',
  });
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function friendlyError(
  error: unknown,
  t: (
    key: string,
    vars?: TranslationVars,
  ) => string,
): string {
  if (error instanceof ApiError) {
    if (error.code === 'NETWORK') {
      return t('errors.network');
    }

    if (
      error.code === 'VALIDATION_ERROR' &&
      error.fieldErrors &&
      Array.isArray(error.fieldErrors._) &&
      error.fieldErrors._.length > 0
    ) {
      return (
        error.fieldErrors._[0] ??
        t('errors.VALIDATION_ERROR')
      );
    }

    const translated = t(`errors.${error.code}`);

    const text = translated === `errors.${error.code}`
      ? error.message || t('errors.generic')
      : translated;

    // A server fault carries no useful detail for the user; add the request
    // reference so the failing call can be found in the server logs.
    return error.status >= 500 && error.requestId
      ? `${text} (Ref: ${error.requestId})`
      : text;
  }

  if (
    isRecord(error) &&
    typeof error.message === 'string' &&
    error.message
  ) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return t('errors.generic');
}

export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldMap?: Record<string, Path<T>>,
): boolean {
  if (
    !(error instanceof ApiError) ||
    !error.fieldErrors
  ) {
    return false;
  }

  let applied = false;

  for (const [serverField, messages] of Object.entries(
    error.fieldErrors,
  )) {
    if (
      serverField === '_' ||
      !Array.isArray(messages) ||
      !messages[0]
    ) {
      continue;
    }

    const target = fieldMap
      ? fieldMap[serverField]
      : (serverField as Path<T> | undefined);

    if (!target) continue;

    setError(target, {
      type: 'server',
      message: messages[0],
    });

    applied = true;
  }

  return applied;
}