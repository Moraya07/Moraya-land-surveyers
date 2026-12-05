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
import { MainContent } from './MainContent';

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

        <div className="min-w-0 lg:ml-[256px]">
          <TopBar
            profilePath="/admin/profile"
            homePath="/admin"
          />

          <MainContent breakpoint="lg" />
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