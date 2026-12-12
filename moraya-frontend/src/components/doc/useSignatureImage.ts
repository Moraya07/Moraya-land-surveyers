import { useQuery } from '@tanstack/react-query';

import { api } from '../../api/client';
import type { SignatureInfo } from '../../api/types';

/**
 * Loads the saved company signature as an image URL for the bill.
 * The image route needs the login token, so it cannot be used as a plain <img src>.
 * Uses the same query key as the Settings screen, so the image is fetched once.
 * Returns null when no signature is saved or while it is loading / if it fails
 * (the bill is still shown, just without the image).
 */
export function useSignatureImage(signature: SignatureInfo | null | undefined): string | null {
  const query = useQuery({
    queryKey: ['signature-image', signature?.updatedAt ?? null],
    enabled: Boolean(signature),
    queryFn: async () => URL.createObjectURL((await api.download('/signature')).blob),
    staleTime: Infinity,
  });

  return signature ? query.data ?? null : null;
}
