import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Tiny in-memory stand-in for the Supabase client. It records every call so
 * tests can assert WHAT was written (insert / update / upsert, payload,
 * filters) without a real database.
 */
export interface FakeCall {
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc';
  payload?: unknown;
  filters: unknown[][];
  single: boolean;
}

export interface FakeResult {
  data?: unknown;
  error?: { message: string; code?: string } | null;
  count?: number | null;
}

export function createFakeDb(
  respond: (call: FakeCall) => FakeResult | void,
): { db: SupabaseClient; calls: FakeCall[] } {
  const calls: FakeCall[] = [];

  const run = (call: FakeCall) => {
    calls.push(call);
    const result = respond(call) ?? {};

    return {
      data: result.data ?? null,
      error: result.error ?? null,
      count: result.count ?? null,
    };
  };

  const filterMethods = [
    'select', 'eq', 'neq', 'or', 'not', 'in', 'gte', 'lte', 'gt', 'lt',
    'ilike', 'order', 'range', 'limit', 'is', 'contains', 'overlaps',
  ];

  const db = {
    from(table: string) {
      const call: FakeCall = {
        table,
        op: 'select',
        payload: undefined,
        filters: [],
        single: false,
      };

      const builder: Record<string, unknown> = {};

      for (const method of filterMethods) {
        builder[method] = (...args: unknown[]) => {
          call.filters.push([method, ...args]);
          return builder;
        };
      }

      for (const op of ['insert', 'update', 'upsert'] as const) {
        builder[op] = (payload: unknown) => {
          call.op = op;
          call.payload = payload;
          return builder;
        };
      }

      builder.delete = () => {
        call.op = 'delete';
        return builder;
      };

      builder.maybeSingle = () => {
        call.single = true;
        return Promise.resolve(run(call));
      };

      builder.single = builder.maybeSingle;

      builder.then = (
        resolve: (value: unknown) => unknown,
        reject: (reason: unknown) => unknown,
      ) => Promise.resolve(run(call)).then(resolve, reject);

      return builder;
    },

    rpc(name: string, args: unknown) {
      return Promise.resolve(
        run({
          table: `rpc:${name}`,
          op: 'rpc',
          payload: args,
          filters: [],
          single: false,
        }),
      );
    },
  };

  return { db: db as unknown as SupabaseClient, calls };
}
