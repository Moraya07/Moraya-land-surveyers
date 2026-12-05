import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserRound } from 'lucide-react';

import { api } from '../../api/client';
import { initials } from '../../lib/format';
import { cn } from '../../lib/cn';

export interface AvatarProps {
  name: string;
  /** Used directly when given (for example a local preview). */
  src?: string | null;
  /** With photoVersion, the employee's saved photo is loaded from the API. */
  employeeId?: string | null;
  /** The photoUpdatedAt value; empty means the person has no photo. */
  photoVersion?: string | null;
  size?: number;
  className?: string;
}

/**
 * Loads a saved profile photo. The photo endpoint needs the sign-in token,
 * so it cannot be used as a plain <img src>. The version is part of the
 * cache key, so a new photo is fetched and an unchanged one is not.
 */
export function useEmployeePhoto(
  employeeId?: string | null,
  photoVersion?: string | null,
): string | null {
  const enabled = Boolean(employeeId && photoVersion);

  const query = useQuery({
    queryKey: ['photo', employeeId, photoVersion],
    queryFn: async () => {
      const { blob } = await api.download(
        `/employees/${employeeId}/photo`,
      );

      return blob;
    },
    enabled,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const blob = enabled ? query.data : undefined;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }

    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  return url;
}

export function Avatar({
  name,
  src,
  employeeId,
  photoVersion,
  size = 32,
  className,
}: AvatarProps) {
  const label = name.trim() || 'User';
  const loaded = useEmployeePhoto(employeeId, photoVersion);
  const image = src ?? loaded;

  const dimensions = {
    width: size,
    height: size,
  };

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-soft font-semibold text-ink',
        className,
      )}
      style={dimensions}
      role="img"
      aria-label={label}
    >
      {image ? (
        <img
          src={image}
          alt=""
          width={size}
          height={size}
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : name.trim() ? (
        <span
          className="select-none"
          style={{ fontSize: Math.max(10, Math.round(size * 0.34)) }}
        >
          {initials(name)}
        </span>
      ) : (
        <UserRound
          size={Math.max(14, Math.round(size * 0.55))}
          aria-hidden="true"
        />
      )}
    </span>
  );
}
