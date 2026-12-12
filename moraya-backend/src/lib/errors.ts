export class AppError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static validation(
    fieldErrors: Record<string, string[]>,
    message = 'Please check the submitted fields.',
  ): AppError {
    return new AppError('VALIDATION_ERROR', 422, message, fieldErrors);
  }

  static unauthenticated(message = 'Please sign in to continue.'): AppError {
    return new AppError('UNAUTHENTICATED', 401, message);
  }

  static forbidden(
    message = 'You do not have access to this feature.',
    code = 'FORBIDDEN',
  ): AppError {
    return new AppError(code, 403, message);
  }

  static notFound(entityLabel: string): AppError {
    return new AppError('NOT_FOUND', 404, `${entityLabel} was not found.`);
  }

  static conflict(message: string, code = 'CONFLICT'): AppError {
    return new AppError(code, 409, message);
  }

  static badRequest(message: string): AppError {
    return new AppError('BAD_REQUEST', 400, message);
  }

  static tooLarge(
    message = 'The request payload is too large.',
    code = 'PAYLOAD_TOO_LARGE',
  ): AppError {
    return new AppError(code, 413, message);
  }

  static tooManyRequests(
    message = 'Too many attempts. Please wait a minute and try again.',
    code = 'RATE_LIMITED',
  ): AppError {
    return new AppError(code, 429, message);
  }

  static internal(): AppError {
    return new AppError(
      'INTERNAL_ERROR',
      500,
      'Something went wrong. Please try again.',
    );
  }
}

const RPC_ERROR_MAP: Record<string, { status: number; code: string }> = {
  INVALID_STATE: { status: 409, code: 'INVALID_STATE' },
  NOT_FOUND: { status: 404, code: 'NOT_FOUND' },
  LOCKED: { status: 409, code: 'LOCKED' },
  VALIDATION_ERROR: { status: 422, code: 'VALIDATION_ERROR' },
  DUPLICATE: { status: 409, code: 'DUPLICATE' },
};

export function fromSupabaseError(
  err: { message: string; code?: string },
): AppError {
  const rpcMatch = /^([A-Z_]+):\s*(.*)$/.exec(err.message);

  if (rpcMatch) {
    const mapped = RPC_ERROR_MAP[rpcMatch[1] ?? ''];

    if (mapped) {
      const message = rpcMatch[2]?.trim();

      return new AppError(
        mapped.code,
        mapped.status,
        message || 'The requested operation could not be completed.',
      );
    }
  }

  if (err.code === '23505') {
    return AppError.conflict(
      'This record already exists.',
      'DUPLICATE',
    );
  }

  if (err.code === '23503') {
    return AppError.conflict(
      'This record is linked to other data.',
    );
  }

  // NOT NULL / CHECK violations: the request carried data the table rejects.
  // Log the real error, but give the client a clear, safe message.
  if (err.code === '23502' || err.code === '23514') {
    console.error('[db-error]', {
      code: err.code,
      message: err.message,
    });

    return AppError.validation(
      {},
      'Some details are missing or not valid. Please check and try again.',
    );
  }

  if (err.code === 'PGRST116') {
    return AppError.notFound('Record');
  }

  // Server log only: the real database error. The client still gets
  // the generic message below.
  console.error('[db-error]', {
    code: err.code ?? null,
    message: err.message,
  });

  return AppError.internal();
}