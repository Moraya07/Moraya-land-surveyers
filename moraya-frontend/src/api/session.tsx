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

  // The refresh token this app instance knows about. If another tab,
  // the browser or the installed app signs in as someone else, the stored
  // token changes and this instance must reload to match it.
  const knownRt = useRef<string | null>(null);

  const applyUserPreferences = useCallback(
    (me: Me) => {
      setLang(me.preferences.language);
      setTheme(me.preferences.theme);
    },
    [setLang, setTheme],
  );

  const becomeAnonymous = useCallback(
    (message?: string) => {
      setAccessToken(null);
      knownRt.current = null;
      storage.removeItem('moraya.rt');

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

  const refreshMe = useCallback(async () => {
    const me = await api.get<Me>('/me');

    setUser(me);
    setStatus('authenticated');

    applyUserPreferences(me);
  }, [applyUserPreferences]);

  const logout = useCallback(async () => {
    try {
      await api.post<null>('/auth/logout', {});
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
        knownRt.current = token;
        storage.setItem('moraya.rt', token);
      },

      clear: () => {
        knownRt.current = null;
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
   * Restore the session when the application starts.
   *
   * If a refresh token exists:
   * 1. POST /auth/refresh
   * 2. Store the new access and refresh tokens
   * 3. GET /me
   *
   * Otherwise, start as anonymous.
   */
  useEffect(() => {
    let active = true;

    async function initialize(): Promise<void> {
      const refreshToken = storage.getItem('moraya.rt');
      knownRt.current = refreshToken;

      if (!refreshToken) {
        if (active) {
          setStatus('anonymous');
        }

        return;
      }

      try {
        const refreshed =
          await api.post<RefreshResponse>(
            '/auth/refresh',
            { refreshToken },
          );

        if (
          !refreshed.accessToken ||
          !refreshed.refreshToken
        ) {
          throw new Error(
            'Invalid refresh response.',
          );
        }

        setAccessToken(refreshed.accessToken);

        knownRt.current = refreshed.refreshToken;

        storage.setItem(
          'moraya.rt',
          refreshed.refreshToken,
        );

        const me = await api.get<Me>('/me');

        if (!active) return;

        setUser(me);
        setStatus('authenticated');

        applyUserPreferences(me);
      } catch {
        if (!active) return;

        setAccessToken(null);
        storage.removeItem('moraya.rt');

        setUser(null);
        setStatus('anonymous');
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [applyUserPreferences]);

  /*
   * Same browser, same storage: another tab or the installed app can
   * sign in as a different person. When the stored login changes,
   * reload so this screen shows the account that is really signed in.
   */
  useEffect(() => {
    function resync(): void {
      if (storage.getItem('moraya.rt') !== knownRt.current) {
        window.location.replace('/');
      }
    }

    function onStorage(event: StorageEvent): void {
      if (event.key === 'moraya.rt' || event.key === null) {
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
      knownRt.current = result.refreshToken;

      storage.setItem(
        'moraya.rt',
        result.refreshToken,
      );

      setUser(result.user);
      setStatus('authenticated');

      applyUserPreferences(result.user);

      await queryClient.invalidateQueries();
    },
    [applyUserPreferences],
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