import type { ReactNode } from 'react';

import {
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom';

import type { Permission } from '../../api/types';

import { useAuth } from '../../api/session';
import { NoAccessPage } from '../../pages/NoAccessPage';
import { roleHome } from '../../lib/roleHome';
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

/*
 * Wrong area for this account: go to the right home.
 * No "permission denied" page for that.
 */
export function RequireAdmin() {
  const { isAdmin, user } = useAuth();

  if (!isAdmin) {
    return <Navigate to={roleHome(user?.role)} replace />;
  }

  return <Outlet />;
}

export function RequireWorker() {
  const { isWorker, user } = useAuth();

  if (!isWorker) {
    return <Navigate to={roleHome(user?.role)} replace />;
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

/*
 * Workers whose salary is hidden must not reach the salary pages by typing
 * the address. The server also refuses; this just avoids a broken screen.
 */
export function RequireSalaryVisible() {
  const { user } = useAuth();

  if (!user?.salaryVisible) {
    return <NoAccessPage />;
  }

  return <Outlet />;
}
