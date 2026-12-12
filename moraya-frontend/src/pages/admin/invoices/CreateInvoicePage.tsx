import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { api } from '../../../api/client';
import { friendlyError } from '../../../api/errors';
import { invalidate } from '../../../api/invalidate';
import type { InvoiceDto, SiteDto, VisitSuggestion } from '../../../api/types';
import { useT } from '../../../i18n';
import { formatDate, todayISO } from '../../../lib/format';
import { useReturnTo } from '../../../lib/returnTo';
import { PageHeader } from '../../../components/data/PageHeader';
import { Money } from '../../../components/data/Money';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { FormField } from '../../../components/ui/fields/FormField';
import { DateInput } from '../../../components/ui/fields/DateInput';
import { MoneyInput } from '../../../components/ui/fields/MoneyInput';
import { SearchSelect } from '../../../components/ui/fields/SearchSelect';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Textarea } from '../../../components/ui/fields/Textarea';

interface InvoiceDraftItem {
  description: string;
  quantity: string;
  unit: string;
  ratePaise: number | null;
}

interface InvoiceItemPayload {
  description: string;
  quantity: number;
  unit: string;
  ratePaise: number;
}

interface SaveVariables {
  payload: Record<string, unknown>;
  mode: 'draft' | 'preview';
}

const newItem = (description = ''): InvoiceDraftItem => ({
  description,
  quantity: '1',
  unit: 'VISIT',
  ratePaise: null,
});

function parseQuantity(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const quantity = Number(trimmed);
  return Number.isFinite(quantity) && quantity > 0 && quantity <= 99999.99
    ? quantity
    : null;
}

function lineAmount(item: InvoiceDraftItem): number | null {
  const quantity = parseQuantity(item.quantity);
  if (quantity === null || item.ratePaise === null || item.ratePaise <= 0) return null;
  return Math.round((Math.round(quantity * 100) * item.ratePaise) / 100);
}

function dateChip(value: string): string {
  return formatDate(value).slice(0, 6);
}

export function CreateInvoicePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const { id = '' } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const isEdit = Boolean(id);
  const { back: returnBack, carry } = useReturnTo('/admin/invoices');

  const [siteId, setSiteId] = useState(searchParams.get('siteId') ?? '');
  const [siteSearch, setSiteSearch] = useState('');
  const [clientName, setClientName] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');
  const [visitDates, setVisitDates] = useState<string[]>([]);
  const [addVisitDate, setAddVisitDate] = useState('');
  const [items, setItems] = useState<InvoiceDraftItem[]>([newItem()]);
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmFetchOpen, setConfirmFetchOpen] = useState(false);
  const [loadedInvoiceId, setLoadedInvoiceId] = useState('');
  // Entries behind each pre-loaded visit day, and days skipped as already billed.
  const [visitInfo, setVisitInfo] = useState<{
    entriesByDate: Record<string, number>;
    entryCount: number;
    alreadyBilled: number;
  } | null>(null);
  // Once the admin edits the visit list by hand, we stop overwriting it automatically.
  const visitsTouchedRef = useRef(false);
  const latestSiteRef = useRef('');
  latestSiteRef.current = siteId;

  const invoiceQuery = useQuery({
    queryKey: ['invoices', 'detail', id],
    queryFn: () => api.get<InvoiceDto>(`/invoices/${id}`),
    enabled: isEdit,
  });

  const sitesQuery = useQuery({
    queryKey: ['invoices', 'site-search', siteSearch],
    queryFn: () => api.getList<SiteDto>('/sites', {
      q: siteSearch,
      page: 1,
      pageSize: 20,
    }),
  });

  const selectedSiteQuery = useQuery({
    queryKey: ['invoices', 'selected-site', siteId],
    queryFn: () => api.get<SiteDto>(`/sites/${siteId}`),
    enabled: Boolean(siteId) && !(sitesQuery.data?.data.some((site) => site.id === siteId)),
  });

  const siteItems = useMemo(() => {
    const found = sitesQuery.data?.data ?? [];
    if (selectedSiteQuery.data && !found.some((site) => site.id === selectedSiteQuery.data?.id)) {
      return [selectedSiteQuery.data, ...found];
    }
    return found;
  }, [sitesQuery.data, selectedSiteQuery.data]);

  const selectedSite = siteItems.find((site) => site.id === siteId);

  useEffect(() => {
    if (!isEdit || !invoiceQuery.data || loadedInvoiceId === invoiceQuery.data.id) return;

    const invoice = invoiceQuery.data;
    if (invoice.status !== 'DRAFT') {
      window.dispatchEvent(new CustomEvent('moraya:toast', {
        detail: { type: 'error', message: t('invoiceForm.locked') },
      }));
      navigate(carry(`/admin/invoices/${id}`), { replace: true, state: { from: location.pathname } });
      return;
    }

    setSiteId(invoice.site.id);
    setClientName(invoice.clientName);
    setInvoiceDate(invoice.invoiceDate);
    setPeriodFrom(invoice.periodFrom ?? '');
    setPeriodTo(invoice.periodTo ?? '');
    setVisitDates(invoice.visitDates);
    setItems(invoice.items.map((item) => ({
      description: item.description,
      quantity: String(item.quantity),
      unit: item.unit,
      ratePaise: item.ratePaise,
    })));
    setRemarks(invoice.remarks ?? '');
    setLoadedInvoiceId(invoice.id);
  }, [id, invoiceQuery.data, isEdit, loadedInvoiceId, location.pathname, navigate, t]);

  useEffect(() => {
    if (isEdit || !selectedSite || clientName.trim()) return;
    setClientName(selectedSite.clientName);
    setItems((current) => {
      if (current.length === 0) return [newItem(`Survey work at ${selectedSite.name}`)];
      if (!current[0].description.trim()) {
        return current.map((item, index) => index === 0
          ? { ...item, description: `Survey work at ${selectedSite.name}` }
          : item);
      }
      return current;
    });
  }, [clientName, isEdit, selectedSite]);

  // Pre-load the site's visit rate into the first line as soon as the site is known.
  useEffect(() => {
    if (isEdit || !selectedSite?.defaultRatePaise) return;
    const rate = selectedSite.defaultRatePaise;
    setItems((current) => current.map((item, index) => index === 0 && item.ratePaise === null
      ? { ...item, ratePaise: rate }
      : item));
  }, [isEdit, selectedSite]);

  const visitMutation = useMutation({
    mutationFn: (request: { siteId: string; from: string; to: string }) =>
      api.get<VisitSuggestion>('/invoices/visit-suggestion', {
        siteId: request.siteId,
        // Period is optional: without it every visit not yet billed is loaded.
        ...(request.from ? { from: request.from } : {}),
        ...(request.to ? { to: request.to } : {}),
        ...(isEdit ? { invoiceId: id } : {}),
      }),
    onSuccess: (suggestion) => {
      // Ignore a late answer for a site the admin has already switched away from.
      if (suggestion.siteId !== latestSiteRef.current) return;
      setVisitDates(suggestion.visitDates);
      setVisitInfo({
        entriesByDate: Object.fromEntries(suggestion.visits.map((visit) => [visit.date, visit.entries])),
        entryCount: suggestion.entryCount,
        alreadyBilled: suggestion.alreadyBilledDates.length,
      });
      setItems((current) => current.map((item, index) => index === 0 ? {
        ...item,
        quantity: suggestion.quantity > 0 ? String(suggestion.quantity) : item.quantity,
        ratePaise: item.ratePaise === null && suggestion.suggestedRatePaise !== null
          ? suggestion.suggestedRatePaise
          : item.ratePaise,
      } : item));
      setConfirmFetchOpen(false);
    },
  });

  function fetchVisits() {
    visitsTouchedRef.current = false;
    visitMutation.mutate({ siteId, from: periodFrom, to: periodTo });
  }

  // New invoice: load the site's visits (and rate) automatically when the site or
  // period changes, unless the admin has already adjusted the visit list by hand.
  const autoFetchVisits = visitMutation.mutate;
  useEffect(() => {
    if (isEdit || !siteId || visitsTouchedRef.current) return;
    if (periodFrom && periodTo && periodFrom > periodTo) return;
    autoFetchVisits({ siteId, from: periodFrom, to: periodTo });
  }, [autoFetchVisits, isEdit, periodFrom, periodTo, siteId]);

  const saveMutation = useMutation({
    mutationFn: async ({ payload }: SaveVariables) => isEdit
      ? api.patch<InvoiceDto>(`/invoices/${id}`, payload)
      : api.post<InvoiceDto>('/invoices', payload),
    onSuccess: async (invoice, variables) => {
      await invalidate(queryClient, 'invoices');
      navigate(carry(variables.mode === 'preview'
        ? `/admin/invoices/${invoice.id}/print`
        : `/admin/invoices/${invoice.id}`), { replace: true });
    },
  });

  const liveTotal = items.reduce((total, item) => total + (lineAmount(item) ?? 0), 0);
  const isBusy = saveMutation.isPending || visitMutation.isPending;

  function changeSite(nextId: string | null, site?: SiteDto) {
    setSiteId(nextId ?? '');
    setFieldErrors((current) => ({ ...current, site: '' }));
    if (site) {
      setClientName(site.clientName);
      setItems((current) => current.map((item, index) => index === 0 &&
        (!item.description.trim() || item.description.startsWith('Survey work at '))
        ? { ...item, description: `Survey work at ${site.name}` }
        : item));
    } else {
      setClientName('');
    }
    setVisitDates([]);
    setVisitInfo(null);
    visitsTouchedRef.current = false;
  }

  function addDate() {
    if (!addVisitDate) return;
    if (visitDates.includes(addVisitDate)) {
      setFieldErrors((current) => ({ ...current, visits: t('invoiceForm.duplicateDate') }));
      return;
    }
    if (visitDates.length >= 100) {
      setFieldErrors((current) => ({ ...current, visits: t('invoiceForm.maxVisits') }));
      return;
    }
    visitsTouchedRef.current = true;
    setVisitDates((current) => [...current, addVisitDate].sort());
    setAddVisitDate('');
    setFieldErrors((current) => ({ ...current, visits: '' }));
  }

  function updateItem(index: number, patch: Partial<InvoiceDraftItem>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index
      ? { ...item, ...patch }
      : item));
  }

  function validateAndBuildPayload(): Record<string, unknown> | null {
    const nextErrors: Record<string, string> = {};
    const site = selectedSite;

    if (!siteId || !site) nextErrors.site = t('invoiceForm.required');
    if (!clientName.trim() || clientName.trim().length > 100) nextErrors.client = t('invoiceForm.clientValidation');
    if (!invoiceDate || invoiceDate > todayISO()) nextErrors.date = t('invoiceForm.dateValidation');
    if (periodFrom && periodTo && periodFrom > periodTo) nextErrors.periodTo = t('invoiceForm.periodValidation');
    if (visitDates.length > 100 || new Set(visitDates).size !== visitDates.length) nextErrors.visits = t('invoiceForm.visitsValidation');
    if (items.length < 1 || items.length > 30) nextErrors.items = t('invoiceForm.itemsValidation');

    const payloadItems: InvoiceItemPayload[] = [];
    items.forEach((item, index) => {
      const quantity = parseQuantity(item.quantity);
      if (!item.description.trim() || item.description.trim().length > 300) {
        nextErrors[`description-${index}`] = t('invoiceForm.descriptionValidation');
      }
      if (quantity === null) nextErrors[`quantity-${index}`] = t('invoiceForm.quantityValidation');
      if (!item.unit.trim() || item.unit.trim().length > 20) {
        nextErrors[`unit-${index}`] = t('invoiceForm.unitValidation');
      }
      if (item.ratePaise === null || item.ratePaise <= 0 || !Number.isSafeInteger(item.ratePaise)) {
        nextErrors[`rate-${index}`] = t('invoiceForm.rateValidation');
      }
      if (quantity !== null && item.ratePaise !== null && item.ratePaise > 0 && item.description.trim()) {
        payloadItems.push({
          description: item.description.trim(),
          quantity,
          unit: item.unit.trim().toUpperCase(),
          ratePaise: item.ratePaise,
        });
      }
    });

    if (remarks.length > 500) nextErrors.remarks = t('invoiceForm.remarksValidation');
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0 || payloadItems.length !== items.length || !site) return null;

    const payload: Record<string, unknown> = {
      siteId,
      invoiceDate,
      items: payloadItems,
      visitDates,
      remarks: remarks.trim() || null,
    };

    if (periodFrom) payload.periodFrom = periodFrom;
    else if (isEdit) payload.periodFrom = null;
    if (periodTo) payload.periodTo = periodTo;
    else if (isEdit) payload.periodTo = null;
    if (clientName.trim() !== site.clientName) payload.clientName = clientName.trim();

    return payload;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    const payload = validateAndBuildPayload();
    if (!payload) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const mode = submitter?.value === 'preview' ? 'preview' : 'draft';
    saveMutation.mutate({ payload, mode });
  }

  if (isEdit && (invoiceQuery.isLoading || (invoiceQuery.data && loadedInvoiceId !== invoiceQuery.data.id))) {
    return <div className="mx-auto max-w-[860px] space-y-4"><div className="h-8 w-1/2 animate-pulse rounded bg-neutral-soft" /><div className="h-96 animate-pulse rounded-lg bg-neutral-soft" /></div>;
  }

  if (isEdit && invoiceQuery.error) {
    return <div className="mx-auto max-w-[860px] rounded-lg border border-bad/30 bg-bad-soft p-4 text-sm text-bad" role="alert">{friendlyError(invoiceQuery.error, t)}</div>;
  }

  return (
    <div className="mx-auto max-w-[860px] space-y-5">
      <PageHeader title={isEdit ? t('invoiceForm.editTitle') : t('invoiceForm.title')} backTo={isEdit ? carry(`/admin/invoices/${id}`) : returnBack} />

      <form onSubmit={submit} noValidate className="space-y-5">
        <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <h2 className="text-base font-semibold text-ink">{t('invoiceForm.details')}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label={t('invoiceForm.site')} htmlFor="invoice-site" required error={fieldErrors.site} className="sm:col-span-2">
              <SearchSelect<SiteDto>
                id="invoice-site"
                value={siteId || null}
                onChange={changeSite}
                items={siteItems}
                getId={(site) => site.id}
                getLabel={(site) => site.name}
                getSublabel={(site) => `${site.clientName} · ${site.location}`}
                loading={sitesQuery.isLoading || selectedSiteQuery.isLoading}
                onSearch={setSiteSearch}
                placeholder={t('invoiceForm.sitePlaceholder')}
                emptyText={t('invoiceForm.noSites')}
                invalid={Boolean(fieldErrors.site)}
              />
            </FormField>
            <FormField label={t('invoiceForm.client')} htmlFor="invoice-client" required error={fieldErrors.client}>
              <TextInput id="invoice-client" value={clientName} onChange={(event) => setClientName(event.currentTarget.value)} maxLength={100} invalid={Boolean(fieldErrors.client)} />
            </FormField>
            <FormField label={t('invoiceForm.date')} htmlFor="invoice-date" required error={fieldErrors.date}>
              <DateInput id="invoice-date" value={invoiceDate} onChange={setInvoiceDate} max={todayISO()} invalid={Boolean(fieldErrors.date)} required />
            </FormField>
            <FormField label={t('invoiceForm.periodFrom')} htmlFor="invoice-period-from">
              <DateInput id="invoice-period-from" value={periodFrom} onChange={setPeriodFrom} max={periodTo || undefined} />
            </FormField>
            <FormField label={t('invoiceForm.periodTo')} htmlFor="invoice-period-to" error={fieldErrors.periodTo}>
              <DateInput id="invoice-period-to" value={periodTo} onChange={setPeriodTo} min={periodFrom || undefined} invalid={Boolean(fieldErrors.periodTo)} />
            </FormField>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">{t('invoiceForm.visits')} <span className="text-muted">({visitDates.length})</span></h2>
            <Button type="button" variant="secondary" disabled={!siteId || (Boolean(periodFrom) && Boolean(periodTo) && periodFrom > periodTo) || visitMutation.isPending} loading={visitMutation.isPending} onClick={() => visitDates.length > 0 ? setConfirmFetchOpen(true) : fetchVisits()}>{t('invoiceForm.fetchVisits')}</Button>
          </div>
          <p className="text-sm text-muted">{t('invoiceForm.visitsHelp')}</p>
          {visitInfo && (
            <p className="text-sm text-ink" role="status">
              {t('invoiceForm.visitsLoaded', { visits: visitDates.length, entries: visitInfo.entryCount })}
              {visitInfo.alreadyBilled > 0 && <span className="text-muted"> {t('invoiceForm.visitsSkipped', { n: visitInfo.alreadyBilled })}</span>}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {visitDates.map((date) => (
              <span key={date} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-page px-3 text-xs text-ink">
                {dateChip(date)}
                {(visitInfo?.entriesByDate[date] ?? 0) > 1 && <span className="text-muted">×{visitInfo?.entriesByDate[date]}</span>}
                <button type="button" aria-label={t('invoiceForm.removeDate', { date: dateChip(date) })} onClick={() => { visitsTouchedRef.current = true; setVisitDates((current) => current.filter((value) => value !== date)); }} className="touch inline-flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-neutral-soft hover:text-ink"><X size={14} /></button>
              </span>
            ))}
            {visitDates.length === 0 && <span className="text-sm text-muted">{t('invoiceForm.noVisits')}</span>}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <FormField label={t('invoiceForm.addDate')} htmlFor="invoice-add-visit" className="flex-1">
              <DateInput id="invoice-add-visit" value={addVisitDate} onChange={setAddVisitDate} />
            </FormField>
            <Button type="button" variant="secondary" leftIcon={<Plus size={16} />} disabled={!addVisitDate || visitDates.length >= 100} onClick={addDate}>{t('invoiceForm.addDate')}</Button>
          </div>
          {fieldErrors.visits && <p role="alert" className="text-xs text-bad">{fieldErrors.visits}</p>}
          {visitMutation.error && <p role="alert" className="text-sm text-bad">{friendlyError(visitMutation.error, t)}</p>}
        </section>

        <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">{t('invoiceForm.items')}</h2>
            <span className="text-xs text-muted">{items.length}/30</span>
          </div>
          <datalist id="invoice-units">
            <option value="VISIT" /><option value="DAY" /><option value="POINT" /><option value="KM" /><option value="LUMP SUM" />
          </datalist>
          <div className="space-y-4">
            {items.map((item, index) => (
              <div key={index} className="rounded-lg border border-line p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-ink">{t('invoiceForm.itemNumber', { n: index + 1 })}</h3>
                  {items.length > 1 && <Button type="button" size="sm" variant="ghost" leftIcon={<X size={15} />} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>{t('common.remove')}</Button>}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4">
                  <FormField label={t('invoiceForm.description')} htmlFor={`invoice-description-${index}`} required error={fieldErrors[`description-${index}`]} className="sm:col-span-2 lg:col-span-4">
                    <TextInput id={`invoice-description-${index}`} value={item.description} onChange={(event) => updateItem(index, { description: event.currentTarget.value })} maxLength={300} invalid={Boolean(fieldErrors[`description-${index}`])} />
                  </FormField>
                  <FormField label={t('invoiceForm.quantity')} htmlFor={`invoice-quantity-${index}`} required error={fieldErrors[`quantity-${index}`]}>
                    <TextInput id={`invoice-quantity-${index}`} value={item.quantity} onChange={(event) => updateItem(index, { quantity: event.currentTarget.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 8) })} inputMode="decimal" placeholder="1.00" invalid={Boolean(fieldErrors[`quantity-${index}`])} />
                  </FormField>
                  <FormField label={t('invoiceForm.unit')} htmlFor={`invoice-unit-${index}`} required error={fieldErrors[`unit-${index}`]}>
                    <TextInput id={`invoice-unit-${index}`} value={item.unit} onChange={(event) => updateItem(index, { unit: event.currentTarget.value.slice(0, 20) })} list="invoice-units" maxLength={20} invalid={Boolean(fieldErrors[`unit-${index}`])} />
                  </FormField>
                  <FormField label={t('invoiceForm.rate')} htmlFor={`invoice-rate-${index}`} required error={fieldErrors[`rate-${index}`]}>
                    <MoneyInput id={`invoice-rate-${index}`} value={item.ratePaise} onChange={(ratePaise) => updateItem(index, { ratePaise })} invalid={Boolean(fieldErrors[`rate-${index}`])} />
                  </FormField>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">{t('invoiceForm.amount')}</span>
                    <div className="flex min-h-11 items-center justify-end rounded border border-line bg-page px-3 text-sm font-medium tabular"><Money paise={lineAmount(item)} /></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {fieldErrors.items && <p role="alert" className="text-xs text-bad">{fieldErrors.items}</p>}
          <Button type="button" variant="secondary" leftIcon={<Plus size={16} />} disabled={items.length >= 30} onClick={() => setItems((current) => [...current, newItem()])}>{t('invoiceForm.addItem')}</Button>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-sm font-semibold text-ink">{t('invoiceForm.total')}</span>
            <span className="text-lg font-semibold tabular"><Money paise={liveTotal} /></span>
          </div>
          <p className="text-xs text-muted">{t('invoiceForm.wordsNote')}</p>
        </section>

        <section className="space-y-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <FormField label={t('invoiceForm.remarks')} htmlFor="invoice-remarks" error={fieldErrors.remarks}>
            <Textarea id="invoice-remarks" value={remarks} onChange={(event) => setRemarks(event.currentTarget.value)} rows={3} maxLength={500} showCount />
          </FormField>
        </section>

        {(formError || saveMutation.error) && <p role="alert" className="rounded border border-bad/30 bg-bad-soft px-3 py-2 text-sm text-bad">{formError || friendlyError(saveMutation.error, t)}</p>}
        <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <Button type="button" variant="secondary" disabled={isBusy} onClick={() => navigate(isEdit ? carry(`/admin/invoices/${id}`) : returnBack)}>{t('common.cancel')}</Button>
          <Button type="submit" value="draft" loading={saveMutation.isPending && saveMutation.variables?.mode === 'draft'} disabled={isBusy}>{t('invoiceForm.saveDraft')}</Button>
          <Button type="submit" value="preview" loading={saveMutation.isPending && saveMutation.variables?.mode === 'preview'} disabled={isBusy}>{t('invoiceForm.savePreview')}</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmFetchOpen}
        title={t('invoiceForm.replaceTitle')}
        message={t('invoiceForm.replaceConfirm')}
        confirmLabel={t('invoiceForm.fetchVisits')}
        loading={visitMutation.isPending}
        onConfirm={fetchVisits}
        onClose={() => setConfirmFetchOpen(false)}
      />
    </div>
  );
}