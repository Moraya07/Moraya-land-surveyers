import { describe, expect, it } from 'vitest';
import { BULK_BATCH_SIZE, chunk, runInChunks, type BulkResult } from './bulk';

describe('chunk', () => {
  it('splits in order, with a shorter last part', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

describe('runInChunks', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `id${i}`);

  it('sends chunks one after another and merges the results', async () => {
    const sent: string[][] = [];

    const result = await runInChunks(
      ids,
      async (part) => {
        sent.push(part);
        return { done: part, failed: [] };
      },
      { size: 5 },
    );

    expect(sent.map((p) => p.length)).toEqual([5, 5, 2]);
    expect(result.done).toEqual(ids);
    expect(result.failed).toEqual([]);
  });

  it('keeps failed rows from the server and goes on', async () => {
    const result = await runInChunks(
      ids,
      async (part): Promise<BulkResult> => ({
        done: part.slice(1),
        failed: [{ id: part[0]!, code: 'X', message: 'No' }],
      }),
      { size: 6 },
    );

    expect(result.done).toHaveLength(10);
    expect(result.failed.map((f) => f.id)).toEqual(['id0', 'id6']);
  });

  it('marks a whole chunk failed when its request throws, and still sends the rest', async () => {
    let call = 0;

    const result = await runInChunks(
      ids,
      async (part) => {
        call += 1;
        if (call === 2) throw new Error('Network down');
        return { done: part, failed: [] };
      },
      { size: 5 },
    );

    expect(call).toBe(3);
    expect(result.done).toEqual([...ids.slice(0, 5), ...ids.slice(10)]);
    expect(result.failed.map((f) => f.id)).toEqual(ids.slice(5, 10));
    expect(result.failed[0]).toMatchObject({
      code: 'REQUEST_FAILED',
      message: 'Network down',
    });
  });

  it('reports progress after every chunk', async () => {
    const seen: number[] = [];

    await runInChunks(ids, async (part) => ({ done: part, failed: [] }), {
      size: 5,
      onProgress: (processed) => seen.push(processed),
    });

    expect(seen).toEqual([5, 10, 12]);
  });

  it('defaults to the shared batch size', async () => {
    const sizes: number[] = [];

    await runInChunks(ids, async (part) => {
      sizes.push(part.length);
      return { done: part, failed: [] };
    });

    expect(Math.max(...sizes)).toBe(BULK_BATCH_SIZE);
  });
});
