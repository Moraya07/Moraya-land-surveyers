import { Link } from 'react-router-dom';

import { useAuth } from '../api/session';
import { useT } from '../i18n';

import { EmptyState } from '../components/data/States';

export function NoAccessPage() {
  const { isWorker } = useAuth();
  const { t } = useT();

  const homePath = isWorker ? '/worker' : '/admin';

  return (
    <main className="flex min-h-[70dvh] items-center justify-center bg-page px-4">
      <EmptyState
        title={t('common.noAccessTitle')}
        description={t('common.noAccessText')}
        action={
          <Link
            to={homePath}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            {t('common.goHome')}
          </Link>
        }
      />
    </main>
  );
}