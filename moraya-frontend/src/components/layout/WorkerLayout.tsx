import { Outlet } from 'react-router-dom';
import { useState } from 'react';

import { useAuth } from '../../api/session';

import { getWorkerNav } from './nav';

import { Sidebar } from './Sidebar';
import { TopBar, PageTitleProvider } from './TopBar';
import { BottomTabs } from './BottomTabs';
import { MoreSheet } from './MoreSheet';

export function WorkerLayout() {
  const { user } = useAuth();

  const [moreOpen, setMoreOpen] = useState(false);

  const items = getWorkerNav(
    user?.salaryVisible ?? false,
  );

  const primaryKeys = new Set([
    'nav.home',
    'nav.addWork',
    'nav.myWork',
  ]);

  const tabs = items.filter(
    (item) => primaryKeys.has(item.key),
  );

  const moreItems = items.filter(
    (item) => !primaryKeys.has(item.key),
  );

  return (
    <PageTitleProvider>
      <div className="min-h-screen bg-page">
        <Sidebar
          items={tabs}
          homePath="/worker"
          showMore
          onMore={() => setMoreOpen(true)}
          breakpoint="xl"
        />

        <div className="min-w-0 xl:ml-[240px]">
          <TopBar
            profilePath="/worker/profile"
            homePath="/worker"
          />

          <main className="mx-auto min-h-[calc(100dvh-4rem)] w-full max-w-[1200px] px-4 py-5 pb-[calc(5rem+var(--safe-bottom))] sm:px-6 xl:pb-6 print:ml-0 print:max-w-none print:p-0">
            <Outlet />
          </main>
        </div>

        <BottomTabs
          items={tabs}
          homePath="/worker"
          raisedKey="nav.addWork"
          breakpoint="xl"
          onMore={() => setMoreOpen(true)}
        />

        <MoreSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          items={moreItems}
          profilePath="/worker/profile"
        />
      </div>
    </PageTitleProvider>
  );
}