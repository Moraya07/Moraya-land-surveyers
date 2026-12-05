import { registerSW } from 'virtual:pwa-register';

const CHECK_EVERY_MS = 10 * 60 * 1000;
const RELOAD_FLAG = 'moraya.reloaded-for';

/** The build id of the code that is running right now. */
export const APP_BUILD: string = __APP_BUILD__;
export const APP_VERSION: string = __APP_VERSION__;

async function clearEverything(): Promise<void> {
  try {
    const registrations =
      await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
  } catch {
    // Ignore: a reload still follows.
  }

  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch {
    // Ignore: a reload still follows.
  }
}

/**
 * Asks the server which build is live. When it is not the build that is
 * running, old caches and the old service worker are removed and the
 * page reloads with the new version. A flag stops any reload loop.
 */
async function checkForNewBuild(): Promise<void> {
  if (!navigator.onLine) return;

  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!response.ok) return;

    const data = (await response.json()) as { build?: string };
    const live = data.build;

    if (!live || live === APP_BUILD) return;
    if (sessionStorage.getItem(RELOAD_FLAG) === live) return;

    sessionStorage.setItem(RELOAD_FLAG, live);
    await clearEverything();
    window.location.reload();
  } catch {
    // Offline or blocked: try again later.
  }
}

/**
 * Registers the service worker and keeps the app current. A new deploy
 * is found on launch, when the app returns to the foreground, and every
 * ten minutes.
 */
export function startAppUpdates(): void {
  void checkForNewBuild();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForNewBuild();
    }
  });

  window.setInterval(() => void checkForNewBuild(), CHECK_EVERY_MS);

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
