import { AnnouncementBar, FloatingActions, Footer, Header, SkipLink } from './components/Chrome';
import { findRoute } from './routes';

export function SitePage({ path }: { path: string }) {
  const route = findRoute(path);
  if (!route) return null;
  const Page = route.page;

  return (
    <div className="site-theme relative min-h-screen bg-page text-ink">
      <SkipLink />
      <AnnouncementBar />
      <Header />
      <main id="main" tabIndex={-1}>
        <Page />
      </main>
      <Footer />
      <FloatingActions />
    </div>
  );
}
