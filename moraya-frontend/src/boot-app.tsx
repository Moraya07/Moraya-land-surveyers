import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';

import { I18nProvider } from './i18n';
import { ThemeProvider } from './theme/ThemeProvider';
import { queryClient } from './api/queryClient';
import { SessionProvider } from './api/session';
import { ToastProvider } from './components/ui/Toast';

import { App } from './App';
import { startAppUpdates } from './lib/pwaUpdate';

export function bootApp(): void {
  const rootElement = document.getElementById('root');

  if (!rootElement) {
    throw new Error('Root element #root was not found.');
  }

  createRoot(rootElement).render(
    <I18nProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <SessionProvider>
              <ToastProvider>
                <App />
              </ToastProvider>
            </SessionProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </I18nProvider>,
  );

  startAppUpdates();
}
