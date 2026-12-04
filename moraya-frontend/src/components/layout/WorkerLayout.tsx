import { useState } from 'react';

import { useAuth } from '../../api/session';

import { getWorkerNav } from './nav';

import { Sidebar } from './Sidebar';
import { TopBar, PageTitleProvider } from './TopBar';
import { BottomTabs } from './BottomTabs';
import { MoreSheet } from './MoreSheet';
import { MainContent } from './MainContent';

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

          <MainContent breakpoint="xl" />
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