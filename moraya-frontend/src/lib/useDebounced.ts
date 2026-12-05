import { useEffect, useState } from 'react';

export function useDebounced<T>(value: T, ms = 400): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), ms);
    return () => window.clearTimeout(timeout);
  }, [value, ms]);

  return debouncedValue;
}
