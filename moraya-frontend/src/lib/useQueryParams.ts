import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useQueryParams<T extends Record<string, string>>(
  defaults: T,
): [T, (patch: Partial<T>) => void] {
  const [searchParams, setSearchParams] = useSearchParams();

  const params = useMemo(() => {
    const result = { ...defaults };

    for (const key of Object.keys(defaults) as (keyof T)[]) {
      const value = searchParams.get(String(key));
      if (value !== null) result[key] = value as T[keyof T];
    }

    return result;
  }, [defaults, searchParams]);

  const set = useCallback((patch: Partial<T>) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      const patchKeys = Object.keys(patch);

      for (const key of patchKeys) {
        const value = patch[key as keyof T];
        if (value === undefined || value === '') next.delete(key);
        else next.set(key, String(value));
      }

      if (patchKeys.some((key) => key !== 'page')) {
        next.set('page', '1');
      }

      return next;
    }, { replace: true });
  }, [setSearchParams]);

  return [params, set];
}
