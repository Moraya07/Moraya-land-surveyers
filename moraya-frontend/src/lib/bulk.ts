/**
 * Frontend side of the bulk convention (backend: src/lib/bulk.ts).
 * A bulk endpoint answers { done, failed }.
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
 * Most rows sent in one request. Must match BULK_BATCH_SIZE in the backend
 * (src/lib/bulk.ts), which explains the number: a Worker may make 50 database
 * calls per request on the Free plan, and the heaviest row uses 8.
 */
export const BULK_BATCH_SIZE = 5;

/**
 * Most rows sent in one request for the heavy actions: a fixed salary change
 * and an employee activate or deactivate. Must match BULK_HEAVY_BATCH_SIZE in
 * the backend (src/lib/bulk.ts): one such row uses up to about 14 database
 * calls, so 3 rows fit under the Free plan limit of 50.
 */
export const BULK_HEAVY_BATCH_SIZE = 3;

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const parts: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    parts.push(items.slice(i, i + size));
  }

  return parts;
}

/**
 * Sends the ids in chunks, one request after another, and merges the
 * results. The order is kept. If a whole request fails (for example the
 * network drops) its ids are reported as failed and the next chunk is still
 * sent, so one bad request never loses the rest.
 */
export async function runInChunks(
  ids: readonly string[],
  send: (chunkIds: string[]) => Promise<BulkResult>,
  options: {
    size?: number;
    onProgress?: (processed: number, total: number) => void;
  } = {},
): Promise<BulkResult> {
  const { size = BULK_BATCH_SIZE, onProgress } = options;
  const merged: BulkResult = { done: [], failed: [] };
  let processed = 0;

  for (const part of chunk(ids, size)) {
    try {
      const result = await send(part);

      merged.done.push(...result.done);
      merged.failed.push(...result.failed);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'The request failed.';

      for (const id of part) {
        merged.failed.push({ id, code: 'REQUEST_FAILED', message });
      }
    }

    processed += part.length;
    onProgress?.(processed, ids.length);
  }

  return merged;
}
