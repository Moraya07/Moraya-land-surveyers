import { Outlet } from 'react-router-dom';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import type { AdminDashboard } from '../../api/types';

import { getAdminNav, computeAdminTabs } from './nav';

import { Sidebar } from './Sidebar';
import { TopBar, PageTitleProvider } from './TopBar';
import { BottomTabs } from './BottomTabs';
import { MoreSheet } from './MoreSheet';

export function AdminLayout() {
  const { can, isMainAdmin } = useAuth();

  const [moreOpen, setMoreOpen] = useState(false);

  const items = getAdminNav(can, isMainAdmin);
  const tabs = computeAdminTabs(items);

  const tabKeys = new Set(
    tabs.map((item) => item.key),
  );

  const moreItems = items.filter(
    (item) => !tabKeys.has(item.key),
  );

  const dashboardQuery = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: () => api.get<AdminDashboard>('/admin/dashboard'),
    enabled: can('verification'),
    staleTime: 30_000,
  });

  const badgeCount = can('verification')
    ? dashboardQuery.data?.counts.pendingVerification ?? 0
    : 0;

  return (
    <PageTitleProvider>
      <div className="min-h-screen bg-page">
        <Sidebar
          items={items}
          homePath="/admin"
          badgeCount={badgeCount}
          breakpoint="lg"
        />

        <div className="min-w-0 lg:ml-[240px]">
          <TopBar
            profilePath="/admin/profile"
            homePath="/admin"
          />

          <main className="mx-auto min-h-[calc(100dvh-4rem)] w-full max-w-[1200px] px-4 py-5 pb-[calc(5rem+var(--safe-bottom))] sm:px-6 lg:pb-6 print:ml-0 print:max-w-none print:p-0">
            <Outlet />
          </main>
        </div>

        <BottomTabs
          items={tabs}
          homePath="/admin"
          badgeCount={badgeCount}
          breakpoint="lg"
          onMore={() => setMoreOpen(true)}
        />

        <MoreSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          items={moreItems}
          profilePath="/admin/profile"
        />
      </div>
    </PageTitleProvider>
  );
}