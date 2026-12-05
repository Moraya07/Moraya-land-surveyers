import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';

import { queryClient } from './queryClient';

import { ApiError } from './errors';

import {
  api,
  setAccessToken,
  setAuthLostHandler,
  setRefreshTokenAccessors,
} from './client';

import type { Me, Permission } from './types';

import { storage } from '../lib/storage';
import { useT } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';

export type AuthStatus =
  | 'loading'
  | 'authenticated'
  | 'anonymous';

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: Me;
}

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

interface AuthContextValue {
  status: AuthStatus;
  user: Me | null;

  login: (
    email: string,
    password: string,
  ) => Promise<void>;

  logout: () => Promise<void>;

  refreshMe: () => Promise<void>;

  can: (...perms: Permission[]) => boolean;

  isAdmin: boolean;
  isMainAdmin: boolean;
  isWorker: boolean;
}

const AuthContext =
  createContext<AuthContextValue | null>(null);

/*
 * The last known profile is kept so the app can open without a network
 * connection. It holds no secrets and is only used until the server
 * confirms the session again.
 */
function readCachedMe(): Me | null {
  const raw = storage.getItem('moraya.me');

  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as Me).employeeId === 'string' &&
      typeof (parsed as Me).role === 'string' &&
      Array.isArray((parsed as Me).permissions) &&
      typeof (parsed as Me).preferences === 'object'
    ) {
      return parsed as Me;
    }
  } catch {
    // Ignore a damaged cache.
  }

  return null;
}

function writeCachedMe(me: Me): void {
  storage.setItem('moraya.me', JSON.stringify(me));
}

export function SessionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const navigate = useNavigate();

  const { setLang } = useT();
  const { setTheme } = useTheme();

  const [status, setStatus] =
    useState<AuthStatus>('loading');

  const [user, setUser] = useState<Me | null>(null);

  // The account this app instance is showing. Refresh tokens rotate for the
  // same account, so they cannot identify it. If another tab or the installed
  // app signs in as someone else, or signs out, this instance reloads.
  const knownUserId = useRef<string | null>(null);

  // True while the saved login has not yet been confirmed by the server
  // (the app opened offline). It is retried when the connection returns.
  const pendingRestore = useRef(false);

  const mounted = useRef(true);

  const applyUserPreferences = useCallback(
    (me: Me) => {
      setLang(me.preferences.language);
      setTheme(me.preferences.theme);
    },
    [setLang, setTheme],
  );

  const becomeAnonymous = useCallback(
    (message?: string) => {
      knownUserId.current = null;
      pendingRestore.current = false;
      setAccessToken(null);
      storage.removeItem('moraya.rt');
      storage.removeItem('moraya.me');

      setUser(null);
      setStatus('anonymous');

      void queryClient.cancelQueries();
      queryClient.clear();

      if (message) {
        window.dispatchEvent(
          new CustomEvent('moraya:toast', {
            detail: {
              type: 'error',
              message,
            },
          }),
        );
      }
    },
    [],
  );

  const acceptUser = useCallback(
    (me: Me) => {
      knownUserId.current = me.employeeId;
      writeCachedMe(me);

      setUser(me);
      setStatus('authenticated');

      applyUserPreferences(me);
    },
    [applyUserPreferences],
  );

  const refreshMe = useCallback(async () => {
    const me = await api.get<Me>('/me');

    acceptUser(me);
  }, [acceptUser]);

  const logout = useCallback(async () => {
    try {
      // Silent: choosing to sign out must never show "please sign in again".
      await api.post<null>('/auth/logout', {}, { silent: true });
    } catch {
      // Clear the local session even if the server is unavailable.
    }

    becomeAnonymous();

    navigate('/login', {
      replace: true,
    });
  }, [becomeAnonymous, navigate]);

  /*
   * Register refresh-token storage accessors and
   * the callback used when authentication is lost.
   */
  useEffect(() => {
    setRefreshTokenAccessors({
      get: () => storage.getItem('moraya.rt'),

      set: (token) => {
        storage.setItem('moraya.rt', token);
      },

      clear: () => {
        storage.removeItem('moraya.rt');
      },
    });

    setAuthLostHandler((message) => {
      becomeAnonymous(message);

      navigate('/login', {
        replace: true,
      });
    });

    return () => {
      setAuthLostHandler(null);
    };
  }, [becomeAnonymous, navigate]);

  /*
   * Restore the session.
   *
   * 1. POST /auth/refresh with the saved refresh token
   * 2. GET /me
   *
   * Only a clear rejection (401 or 403) removes the saved login. A network
   * error or server problem keeps it, so opening the app offline does not
   * sign anyone out; the last known profile is shown until the connection
   * returns.
   */
  const restore = useCallback(async (): Promise<void> => {
    const refreshToken = storage.getItem('moraya.rt');

    if (!refreshToken) {
      pendingRestore.current = false;

      if (mounted.current) {
        setStatus('anonymous');
      }

      return;
    }

    try {
      const refreshed = await api.post<RefreshResponse>(
        '/auth/refresh',
        { refreshToken },
      );

      if (!refreshed.accessToken || !refreshed.refreshToken) {
        throw new ApiError({
          status: 401,
          code: 'UNAUTHENTICATED',
          message: 'Invalid refresh response.',
        });
      }

      setAccessToken(refreshed.accessToken);
      storage.setItem('moraya.rt', refreshed.refreshToken);

      const me = await api.get<Me>('/me');

      if (!mounted.current) return;

      const wasPending = pendingRestore.current;
      pendingRestore.current = false;

      acceptUser(me);

      if (wasPending) {
        void queryClient.invalidateQueries();
      }
    } catch (error: unknown) {
      if (!mounted.current) return;

      const rejected =
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403);

      if (rejected) {
        pendingRestore.current = false;
        knownUserId.current = null;

        setAccessToken(null);
        storage.removeItem('moraya.rt');
        storage.removeItem('moraya.me');

        setUser(null);
        setStatus('anonymous');

        return;
      }

      // Offline or the server is having trouble: keep the saved login.
      pendingRestore.current = true;

      const cached = readCachedMe();

      if (cached) {
        knownUserId.current = cached.employeeId;
        setUser(cached);
        setStatus('authenticated');
        applyUserPreferences(cached);
      } else {
        setStatus('anonymous');
      }
    }
  }, [acceptUser, applyUserPreferences]);

  useEffect(() => {
    mounted.current = true;

    void restore();

    return () => {
      mounted.current = false;
    };
  }, [restore]);

  /*
   * Retry confirming the saved login when the connection comes back.
   */
  useEffect(() => {
    function retry(): void {
      if (pendingRestore.current) {
        void restore();
      }
    }

    function onVisible(): void {
      if (document.visibilityState === 'visible') {
        retry();
      }
    }

    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [restore]);

  /*
   * Same browser, same storage: another tab or the installed app can sign in
   * as a different person, or sign out. Reload only in those cases. A plain
   * refresh-token rotation for the same account must not reload this tab,
   * because that could discard a form the person is filling in.
   */
  useEffect(() => {
    function resync(): void {
      const current = knownUserId.current;

      if (!current) return;

      if (!storage.getItem('moraya.rt')) {
        window.location.replace('/');
        return;
      }

      const stored = readCachedMe();

      if (stored && stored.employeeId !== current) {
        window.location.replace('/');
      }
    }

    function onStorage(event: StorageEvent): void {
      if (
        event.key === 'moraya.rt' ||
        event.key === 'moraya.me' ||
        event.key === null
      ) {
        resync();
      }
    }

    function onVisible(): void {
      if (document.visibilityState === 'visible') {
        resync();
      }
    }

    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const login = useCallback(
    async (
      email: string,
      password: string,
    ): Promise<void> => {
      const result =
        await api.post<LoginResponse>(
          '/auth/login',
          {
            email: email.trim(),
            password,
          },
        );

      // Start clean: nothing from a previous account may stay.
      queryClient.clear();

      setAccessToken(result.accessToken);

      storage.setItem(
        'moraya.rt',
        result.refreshToken,
      );

      pendingRestore.current = false;
      acceptUser(result.user);

      await queryClient.invalidateQueries();
    },
    [acceptUser],
  );

  /*
   * Permission checks:
   * - MAIN_ADMIN always passes.
   * - Other roles pass if they have ANY requested permission.
   */
  const can = useCallback(
    (...perms: Permission[]): boolean => {
      if (!user) return false;

      if (user.role === 'MAIN_ADMIN') {
        return true;
      }

      return perms.some((permission) =>
        user.permissions.includes(permission),
      );
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login,
      logout,
      refreshMe,
      can,

      isAdmin:
        user?.role === 'MAIN_ADMIN' ||
        user?.role === 'SUB_ADMIN',

      isMainAdmin:
        user?.role === 'MAIN_ADMIN',

      isWorker:
        user?.role === 'WORKER',
    }),
    [
      status,
      user,
      login,
      logout,
      refreshMe,
      can,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used within a SessionProvider.',
    );
  }

  return context;
}