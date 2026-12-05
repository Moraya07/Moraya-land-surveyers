import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

import { useT } from '../../i18n';

export function OfflineBanner() {
  const { t } = useT();

  const [online, setOnline] = useState(
    () => navigator.onLine,
  );

  useEffect(() => {
    function handleOnline() {
      setOnline(true);
    }

    function handleOffline() {
      setOnline(false);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      className="no-print print:hidden flex min-h-9 items-center justify-center gap-2 bg-warn-soft px-3 py-2 text-center text-xs font-medium text-warn"
    >
      <WifiOff size={15} aria-hidden="true" />
      <span>{t('common.offline')}</span>
    </div>
  );
}