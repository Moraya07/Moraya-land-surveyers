import { useEffect } from 'react';

import { useAuth } from './api/session';
import { useToast } from './components/ui/Toast';

import { AppRoutes } from './routes';
import { Splash } from './components/layout/Splash';
import { OfflineBanner } from './components/layout/OfflineBanner';

interface AuthToastDetail {
  type?: 'success' | 'error' | 'info';
  message?: string;
}

function AuthLostToastBridge() {
  const toast = useToast();

  useEffect(() => {
    function handleAuthToast(event: Event) {
      const detail = (
        event as CustomEvent<AuthToastDetail>
      ).detail;

      if (!detail?.message) return;

      if (detail.type === 'success') {
        toast.success(detail.message);
      } else if (detail.type === 'info') {
        toast.info(detail.message);
      } else {
        toast.error(detail.message);
      }
    }

    window.addEventListener(
      'moraya:toast',
      handleAuthToast,
    );

    return () => {
      window.removeEventListener(
        'moraya:toast',
        handleAuthToast,
      );
    };
  }, [toast]);

  return null;
}

export function App() {
  const { status } = useAuth();

  return (
    <>
      <AuthLostToastBridge />

      {status === 'loading' ? (
        <Splash />
      ) : (
        <>
          <OfflineBanner />
          <AppRoutes />
        </>
      )}
    </>
  );
}