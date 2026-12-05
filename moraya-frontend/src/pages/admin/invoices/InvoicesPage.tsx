import { MobileFilters } from '../../../components/data/MobileFilters';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../api/client';
import type { InvoiceListItem, InvoiceStatus, ListMeta, SiteDto } from '../../../api/types';
import { useT } from '../../../i18n';
import { useQueryParams } from '../../../lib/useQueryParams';
import { useDebounced } from '../../../lib/useDebounced';
import { PageHeader } from '../../../components/data/PageHeader';
import { SummaryStrip } from '../../../components/data/SummaryStrip';
import { ResponsiveList } from '../../../components/data/ResponsiveList';
import { Pagination } from '../../../components/data/Pagination';
import { Money } from '../../../components/data/Money';
import { DateText } from '../../../components/data/DateText';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { Select } from '../../../components/ui/fields/Select';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Button } from '../../../components/ui/Button';

const defaults = { q: '', status: '', clientName: '', siteId: '', from: '', to: '', sort: 'invoiceDate:desc', page: '1' };
const PAGE_SIZE = 25;
type InvoiceMeta = Omit<ListMeta, 'totals'> & { totals?: { totalPaise?: number; paidPaise?: number; outstandingPaise?: number } };

export function InvoicesPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [params, setParams] = useQueryParams(defaults);
  const search = useDebounced(params.q, 300);
  const [siteSearch, setSiteSearch] = useState('');

  const clientsQuery = useQuery({ queryKey: ['invoices', 'clients'], queryFn: () => api.get<string[]>('/sites/clients'), staleTime: 5 * 60 * 1000 });
  const sitesQuery = useQuery({
    queryKey: ['invoices', 'site-search', siteSearch],
    queryFn: () => api.getList<SiteDto>('/sites', { q: siteSearch || undefined, page: 1, pageSize: 20 }),
  });
  const selectedSiteQuery = useQuery({
    queryKey: ['invoices', 'selected-site', params.siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${params.siteId}`),
    enabled: Boolean(params.siteId) && !(sitesQuery.data?.data.some((site) => site.id === params.siteId)),
  });
  const siteItems = useMemo(() => {
    const items = sitesQuery.data?.data ?? [];
    return selectedSiteQuery.data && !items.some((site) => site.id === selectedSiteQuery.data?.id)
      ? [selectedSiteQuery.data, ...items]
      : items;
  }, [sitesQuery.data, selectedSiteQuery.data]);
  const result = useQuery({
    queryKey: ['invoices', 'list', params, search],
    queryFn: () => api.getList<InvoiceListItem>('/invoices', {
      q: search,
      status: params.status,
      clientName: params.clientName,
      siteId: params.siteId,
      from: params.from,
      to: params.to,
      sort: params.sort,
      page: Number(params.page),
      pageSize: PAGE_SIZE,
    }),
  });
  const rows = result.data?.data ?? [];
  const meta = result.data?.meta as InvoiceMeta | undefined;

  const columns = useMemo(() => [
    { key: 'invoiceNo', header: t('invoices.invoiceNo'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}>{row.invoiceNo ?? <span className="text-muted">{t('invoices.draft')}</span>}</span> },
    { key: 'date', header: t('common.date'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><DateText value={row.invoiceDate} /></span> },
    { key: 'client', header: t('invoices.client'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}>{row.clientName}</span> },
    { key: 'site', header: t('invoices.site'), render: (row: InvoiceListItem) => <div className={row.status === 'CANCELLED' ? 'opacity-60' : ''}>{row.site.name}<div className="text-xs text-muted">{row.site.location}</div></div> },
    { key: 'total', header: t('invoices.total'), align: 'right' as const, render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><Money paise={row.totalPaise} /></span> },
    { key: 'paid', header: t('invoices.paid'), align: 'right' as const, render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><Money paise={row.paidPaise} /></span> },
    { key: 'outstanding', header: t('invoices.outstanding'), align: 'right' as const, render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><Money paise={row.outstandingPaise} tone={row.outstandingPaise > 0 ? 'bad' : 'ok'} /></span> },
    { key: 'status', header: t('common.status'), render: (row: InvoiceListItem) => <span className={row.status === 'CANCELLED' ? 'opacity-60' : ''}><StatusBadge kind="invoice" status={row.status} /></span> },
  ], [t]);

  return (
    <div className="space-y-5">
      <PageHeader fab title={t('invoices.title')} actions={<Button onClick={() => navigate('/admin/invoices/new')}>{t('invoices.create')}</Button>} />
      <SummaryStrip items={[
        { label: t('invoices.invoiced'), value: <Money paise={meta?.totals?.totalPaise ?? 0} /> },
        { label: t('invoices.received'), value: <Money paise={meta?.totals?.paidPaise ?? 0} />, tone: 'ok' },
        { label: t('invoices.outstanding'), value: <Money paise={meta?.totals?.outstandingPaise ?? 0} />, tone: (meta?.totals?.outstandingPaise ?? 0) > 0 ? 'warn' : 'ok' },
      ]} />
      <MobileFilters active={Boolean(params.q || params.status || params.clientName || params.siteId || params.from || params.to)}>
      <section className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextInput value={params.q} onChange={(event) => setParams({ q: event.currentTarget.value })} placeholder={t('invoices.searchPlaceholder')} />
        <Select value={params.status} onChange={(status) => setParams({ status })} placeholder={t('invoices.allStatuses')} options={(['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'] as InvoiceStatus[]).map((value) => ({ value, label: t(`status.${value}`) }))} />
        <Select value={params.clientName} onChange={(clientName) => setParams({ clientName })} placeholder={t('invoices.allClients')} options={(clientsQuery.data ?? []).map((client) => ({ value: client, label: client }))} />
        <SearchSelect<SiteDto>
          value={params.siteId || null}
          onChange={(siteId) => setParams({ siteId: siteId ?? '' })}
          items={siteItems}
          getId={(site) => site.id}
          getLabel={(site) => site.name}
          getSublabel={(site) => `${site.clientName} · ${site.location}`}
          loading={sitesQuery.isLoading}
          onSearch={setSiteSearch}
          placeholder={t('invoices.site')}
          emptyText={t('invoices.noSites')}
          clearable
        />
        <DateInput hint={t('picker.fromDate')} max={params.to || undefined} value={params.from} onChange={(from) => setParams({ from })} aria-label={t('common.from')} />
        <DateInput hint={t('picker.toDate')} min={params.from || undefined} value={params.to} onChange={(to) => setParams({ to })} aria-label={t('common.to')} />
        <Select value={params.sort} onChange={(sort) => setParams({ sort })} options={[
          { value: 'invoiceDate:desc', label: t('invoices.sortNewest') },
          { value: 'invoiceNo:desc', label: t('invoices.sortNumber') },
          { value: 'totalPaise:desc', label: t('invoices.sortHighest') },
        ]} />
      </section>
      </MobileFilters>
      <ResponsiveList
        rows={rows}
        getKey={(row) => row.id}
        columns={columns}
        onRowClick={(row) => navigate(`/admin/invoices/${row.id}`)}
        loading={result.isLoading}
        error={result.error}
        onRetry={() => void result.refetch()}
        empty={{ title: t('invoices.empty') }}
        renderCard={(row) => <div className={`space-y-3 ${row.status === 'CANCELLED' ? 'opacity-60' : ''}`}>
          <div className="flex items-start justify-between gap-3"><div><strong>{row.invoiceNo ?? <span className="text-muted">{t('invoices.draft')}</span>}</strong><div className="mt-1 text-xs text-muted">{row.clientName} · {row.site.name}</div></div><StatusBadge kind="invoice" status={row.status} /></div>
          <DateText value={row.invoiceDate} />
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div><span className="block text-muted">{t('invoices.total')}</span><Money paise={row.totalPaise} /></div>
            <div><span className="block text-muted">{t('invoices.paid')}</span><Money paise={row.paidPaise} /></div>
            <div><span className="block text-muted">{t('invoices.outstanding')}</span><Money paise={row.outstandingPaise} /></div>
          </div>
        </div>}
      />
      <Pagination page={Number(params.page)} pageSize={PAGE_SIZE} total={meta?.total ?? 0} onChange={(page) => setParams({ page: String(page) })} />
    </div>
  );
}