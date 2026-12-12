import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

/**
 * Clients of ONE site (GET /sites/clients?siteId=...). A client is the client name
 * of a site, so this is usually one name. Nothing is loaded until a site is chosen.
 */
export function useSiteClients(siteId: string) {
  return useQuery({
    queryKey: ['sites', 'clients', 'by-site', siteId],
    queryFn: () => api.get<string[]>('/sites/clients', { siteId }),
    enabled: Boolean(siteId),
    staleTime: 60 * 1000,
  });
}
