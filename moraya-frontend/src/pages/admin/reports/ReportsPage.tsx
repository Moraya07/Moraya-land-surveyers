import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../api/client';
import { useT } from '../../../i18n';
import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import { SkeletonRows } from '../../../components/data/States';
import { EmptyState, ErrorState } from '../../../components/data/States';

interface ReportCatalogItem {
  key: string;
  title: string;
  group: 'WORK' | 'EXPENSE' | 'INCOME' | 'SALARY' | 'FINANCIAL';
  requiredFilters: string[];
}

const GROUPS: Array<{ key: ReportCatalogItem['group']; labelKey: string }> = [
  { key: 'WORK', labelKey: 'reports.groups.work' },
  { key: 'EXPENSE', labelKey: 'reports.groups.expense' },
  { key: 'INCOME', labelKey: 'reports.groups.income' },
  { key: 'SALARY', labelKey: 'reports.groups.salary' },
  { key: 'FINANCIAL', labelKey: 'reports.groups.financial' },
];

export function ReportsPage() {
  const { t } = useT();
  const navigate = useNavigate();

  const reportsQuery = useQuery({
    queryKey: ['reports', 'catalog'],
    queryFn: () => api.get<ReportCatalogItem[]>('/reports'),
    staleTime: 5 * 60 * 1000,
  });

  const reports = reportsQuery.data ?? [];

  const grouped = useMemo(
    () =>
      GROUPS.map((group) => ({
        ...group,
        reports: reports.filter((report) => report.group === group.key),
      })).filter((group) => group.reports.length > 0),
    [reports],
  );

  return (
    <div className="space-y-5">
      <PageHeader title={t('reports.title')} />

      {reportsQuery.isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((item) => (
            <SkeletonRows key={item} rows={3} />
          ))}
        </div>
      ) : reportsQuery.error ? (
        <ErrorState
          error={reportsQuery.error}
          onRetry={() => void reportsQuery.refetch()}
        />
      ) : reports.length === 0 ? (
        <EmptyState title={t('reports.empty')} />
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <Section key={group.key} title={t(group.labelKey)}>
              <div className="divide-y divide-line">
                {group.reports.map((report) => {
                  const titleKey = `doc.report.${report.key}`;
                  const translatedTitle = t(titleKey);

                  const needs = report.requiredFilters
                    .map((filter) =>
                      filter === 'employeeId'
                        ? t('reports.needs.employee')
                        : filter === 'siteId'
                          ? t('reports.needs.site')
                          : filter,
                    )
                    .join(', ');

                  return (
                    <button
                      key={report.key}
                      type="button"
                      onClick={() =>
                        navigate(`/admin/reports/${report.key}`)
                      }
                      className="touch flex min-h-[64px] w-full items-center gap-3 py-3 text-left hover:bg-neutral-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-neutral-soft text-muted">
                        <FileText size={18} aria-hidden="true" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {translatedTitle === titleKey
                            ? report.title
                            : translatedTitle}
                        </span>

                        <span className="mt-1 block text-xs text-muted">
                          {t(`reports.desc.${report.key}`)}
                        </span>

                        {needs && (
                          <span className="mt-1 block text-xs text-muted">
                            {t('reports.needsLabel')}: {needs}
                          </span>
                        )}
                      </span>

                      <ChevronRight
                        size={18}
                        className="shrink-0 text-muted"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </Section>
          ))}
        </div>
      )}
    </div>
  );
}