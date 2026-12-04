import { registerSW } from 'virtual:pwa-register';

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and keeps the app current.
 *
 * A new deploy is detected on launch, when the app returns to the
 * foreground, and once an hour. When a new version is found it
 * activates at once and the page reloads, so nobody keeps seeing an
 * old copy from the cache.
 */
export function startAppUpdates(): void {
  if (!('serviceWorker' in navigator)) return;

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;

      const check = () => {
        if (!navigator.onLine) return;
        void registration.update().catch(() => undefined);
      };

      window.setInterval(check, CHECK_EVERY_MS);

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}
