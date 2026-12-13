import { cn } from '../../lib/cn';
import { formatPayingBalance, isNegativeBalance } from '../../lib/payingBalance';

export interface PayingBalanceProps {
  paise: number;
  strong?: boolean;
  className?: string;
}

/** Paying balance. A negative balance is red with a minus sign, never hidden. */
export function PayingBalance({ paise, strong = true, className }: PayingBalanceProps) {
  return (
    <span
      className={cn(
        'tabular whitespace-nowrap',
        isNegativeBalance(paise) ? 'text-bad' : 'text-ink',
        strong && 'font-semibold',
        className,
      )}
    >
      {formatPayingBalance(paise)}
    </span>
  );
}
