import type { ReactNode } from 'react';

import {
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';

import type { Permission } from '../../api/types';

import { useAuth } from '../../api/session';
import { NoAccessPage } from '../../pages/NoAccessPage';
import { Splash } from './Splash';

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Splash />;
  }

  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`;

    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(next)}`}
        replace
      />
    );
  }

  return <Outlet />;
}

export function RequireAdmin() {
  const { isAdmin } = useAuth();

  if (!isAdmin) {
    return <NoAccessPage />;
  }

  return <Outlet />;
}

export interface RequirePermissionProps {
  any: Permission[];
  children?: ReactNode;
}

export function RequirePermission({
  any,
  children,
}: RequirePermissionProps) {
  const { can } = useAuth();

  if (!can(...any)) {
    return <NoAccessPage />;
  }

  return children ? <>{children}</> : <Outlet />;
}

export interface RequireMainAdminProps {
  children?: ReactNode;
}

export function RequireMainAdmin({
  children,
}: RequireMainAdminProps) {
  const { isMainAdmin } = useAuth();

  if (!isMainAdmin) {
    return <NoAccessPage />;
  }

  return children ? <>{children}</> : <Outlet />;
}