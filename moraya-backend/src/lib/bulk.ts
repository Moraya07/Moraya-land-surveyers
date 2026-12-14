import { AppError } from './errors';

/**
 * Shared convention for every bulk endpoint.
 *
 * - Rows are processed one at a time, in the order they were sent.
 * - One failure never stops the rest.
 * - The caller writes one audit entry per row (inside `handler`).
 * - The result lists the done ids and the failed ids with a message.
 */
export interface BulkFailure {
  id: string;
  code: string;
  message: string;
}

export interface BulkResult {
  done: string[];
  failed: BulkFailure[];
}

/**
 * Most rows one bulk request may carry.
 *
 * How it was chosen: a Cloudflare Worker may make 50 subrequests per request
 * on the Free plan (10,000 on Paid). Every database call is one subrequest.
 * The sign-in and permission checks use about 3. The heaviest row is an
 * approval that creates the visit income (8 calls: read entry, read site,
 * look for income, next number, insert income, audit income, transition,
 * audit). 3 + 5 x 8 = 43, which fits under 50. 6 rows would not (51).
 *
 * The frontend sends bigger selections in chunks of this size, one after
 * another, and merges the results (frontend/src/lib/bulk.ts keeps the same
 * number). If the Worker is on the Paid plan this can be raised in both places.
 */
export const BULK_BATCH_SIZE = 5;

/**
 * Most rows one request may carry for the heavy bulk actions: a fixed salary
 * change (it fills in missing salary months first) and an employee status
 * change (it also closes salary months, calls the sign-in service and reads
 * the employee back). One such row uses up to about 14 database calls:
 * 3 + 3 x 14 = 45, which fits under the Free plan limit of 50.
 * The frontend keeps the same number (frontend/src/lib/bulk.ts).
 */
export const BULK_HEAVY_BATCH_SIZE = 3;

/** Turns any error into the code and message a bulk result shows. */
export function bulkFailureFrom(error: unknown): {
  code: string;
  message: string;
} {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.message,
    };
  }

  return {
    code: 'INTERNAL_ERROR',
    message: 'Something went wrong. Please try again.',
  };
}

/**
 * Runs `handler` for each id, one at a time. A thrown error is recorded as a
 * failed row and the loop carries on.
 */
export async function runBulk(
  ids: readonly string[],
  handler: (id: string) => Promise<unknown>,
): Promise<BulkResult> {
  const done: string[] = [];
  const failed: BulkFailure[] = [];

  // Sequential on purpose: the order is kept (invoice numbers depend on it)
  // and the number of database calls stays within the Worker limit.
  for (const id of ids) {
    try {
      await handler(id);
      done.push(id);
    } catch (error) {
      failed.push({ id, ...bulkFailureFrom(error) });
    }
  }

  return { done, failed };
}
