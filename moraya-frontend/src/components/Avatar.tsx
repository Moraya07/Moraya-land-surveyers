import { UserRound } from 'lucide-react';

import { initials } from '../lib/format';
import { cn } from '../lib/cn';

export interface AvatarProps {
  name: string;
  size?: number;
  className?: string;
}

export function Avatar({
  name,
  size = 32,
  className,
}: AvatarProps) {
  const label = name.trim() || 'User';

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
      {name.trim() ? (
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