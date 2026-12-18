import { ChevronRight } from 'lucide-react';

export interface Crumb {
  name: string;
  /** Leave out for the current page. */
  href?: string;
}

/** Visible breadcrumb. The same trail goes into the BreadcrumbList JSON-LD in seo.ts. */
export function Breadcrumbs({ items }: { items: readonly Crumb[] }) {
  const link = 'inline-flex min-h-11 items-center hover:text-primary hover:underline';
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1 text-sm text-muted">
        {items.map((item, i) => (
          <li key={item.name} className="inline-flex items-center gap-x-1">
            {i > 0 ? <ChevronRight size={14} aria-hidden="true" /> : null}
            {item.href ? (
              <a href={item.href} className={link}>{item.name}</a>
            ) : (
              <span aria-current="page" className="font-medium text-ink">{item.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
