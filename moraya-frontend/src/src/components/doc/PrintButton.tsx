import { Printer } from 'lucide-react';
import { Button } from '../ui/Button';
import { useT } from '../../i18n';

interface PrintButtonProps {
  label?: string;
}

export function PrintButton({ label }: PrintButtonProps) {
  const { t } = useT();

  return (
    <Button
      type="button"
      variant="secondary"
      leftIcon={<Printer size={16} aria-hidden="true" />}
      onClick={() => window.print()}
    >
      {label ?? t('common.print')}
    </Button>
  );
}