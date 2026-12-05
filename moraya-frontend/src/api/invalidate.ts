import type { QueryClient } from '@tanstack/react-query';

export async function invalidate(
  queryClient: QueryClient,
  ...roots: string[]
): Promise<void> {
  if (roots.length === 0) return;

  await Promise.all(
    roots.map((root) =>
      queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === root,
      }),
    ),
  );
}