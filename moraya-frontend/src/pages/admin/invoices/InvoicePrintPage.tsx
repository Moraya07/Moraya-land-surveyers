
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useReturnTo } from '../../../lib/returnTo';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Share2 } from 'lucide-react';

import { ApiError, friendlyError } from '../../../api/errors';
import { api } from '../../../api/client';
import type { InvoicePrint } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { useT } from '../../../i18n';
import { formatMoney } from '../../../lib/format';
import { canShareFiles, shareFile } from '../../../lib/share';
import { EmptyState, ErrorState, SkeletonBlock } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { EmailShareDialog } from '../../../components/doc/EmailShareDialog';
import { DocumentFrame } from '../../../components/doc/DocumentFrame';
import { InvoiceDocument } from '../../../components/doc/InvoiceDocument';
import { PrintButton } from '../../../components/doc/PrintButton';
import { useInvoiceExcel } from '../../../components/doc/useInvoiceExcel';
import {
  SignatureModeToggle,
  type SignatureMode,
} from '../../../components/doc/SignatureModeToggle';
import { useToast } from '../../../components/ui/Toast';

function hasValue(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export function InvoicePrintPage() {
  const { t } = useT();
  const { isMainAdmin } = useAuth();
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { back, carry } = useReturnTo('/admin/invoices');
  const toast = useToast();

  const [emailOpen, setEmailOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [signatureMode, setSignatureMode] = useState<SignatureMode>('digital');
  const excel = useInvoiceExcel();

  const printQuery = useQuery({
    queryKey: ['invoices', 'print', id],
    queryFn: () => api.get<InvoicePrint>(`/invoices/${id}/print`),
    enabled: Boolean(id),
  });

  const data = printQuery.data;
  const invoice = data?.invoice;

  useEffect(() => {
    if (!invoice) return;
    const previousTitle = document.title;
    document.title = invoice.invoiceNo
      ? invoice.invoiceNo.replace(/\//g, '-')
      : t('invoicePrint.draftTitle');
    return () => {
      document.title = previousTitle;
    };
  }, [invoice?.invoiceNo, t]);

  if (printQuery.isLoading) {
    return (
      <div className="mx-auto w-full max-w-[794px] bg-white p-8 shadow-sm sm:p-[53px]">
        <SkeletonBlock h="h-16" w="w-2/3" className="bg-slate-200" />
        <SkeletonBlock h="h-px" className="my-8 bg-slate-200" />
        <SkeletonBlock h="h-6" w="w-1/3" className="mx-auto bg-slate-200" />
        <div className="mt-8 grid grid-cols-2 gap-8">
          <SkeletonBlock h="h-24" className="bg-slate-200" />
          <SkeletonBlock h="h-24" className="bg-slate-200" />
        </div>
        <SkeletonBlock h="h-48" className="mt-8 bg-slate-200" />
      </div>
    );
  }

  if (
    printQuery.error &&
    printQuery.error instanceof ApiError &&
    printQuery.error.status === 404
  ) {
    return (
      <EmptyState
        title={t('invoicePrint.notFound')}
        description={t('invoicePrint.notFoundDescription')}
        action={
          <Link
            to={back}
            className="inline-flex min-h-11 items-center rounded border border-line px-4 text-sm font-medium text-ink hover:bg-neutral-soft"
          >
            {t('invoicePrint.backToInvoices')}
          </Link>
        }
      />
    );
  }

  if (printQuery.error || !data || !invoice) {
    return (
      <ErrorState
        error={printQuery.error ?? new Error(t('invoicePrint.error'))}
        onRetry={() => void printQuery.refetch()}
      />
    );
  }

  const invoiceLabel = invoice.invoiceNo ?? t('invoicePrint.draftTitle');
  const incomplete =
    !hasValue(data.company.address) ||
    !hasValue(data.company.pan) ||
    !hasValue(data.bank.accountNumber);
  const emailSubject = t('invoicePrint.emailSubject', { no: invoiceLabel });
  const emailBody = t('invoicePrint.emailBody', {
    no: invoiceLabel,
    amount: formatMoney(invoice.totalPaise),
  });
  const shareAvailable = canShareFiles();

  async function shareInvoicePdf() {
    setSharing(true);

    try {
      const result = await api.download(
        `/invoices/${id}/export`,
        { format: 'pdf', signature: signatureMode },
      );
      const file = new File([result.blob], result.filename, {
        type: 'application/pdf',
      });

      await shareFile(
        file,
        emailSubject || t('doc.shareTitle'),
        emailBody,
      );
    } catch (error) {
      toast.error(friendlyError(error, t));
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="no-print sticky top-[var(--topbar-offset)] z-20 space-y-3 border-b border-line bg-page/95 py-3 backdrop-blur">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            className="sm:w-auto"
            onClick={() => navigate(carry(`/admin/invoices/${id}`))}
          >
            {t('invoicePrint.back')}
          </Button>
          <PrintButton label={t('invoicePrint.print')} />
          <Button
            type="button"
            variant="secondary"
            fullWidth
            className="sm:w-auto"
            leftIcon={<FileSpreadsheet size={16} aria-hidden="true" />}
            loading={excel.busyId === id}
            disabled={excel.busyId === id}
            onClick={() => void excel.download(id, signatureMode)}
          >
            {t('doc.downloadExcel')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            fullWidth
            className="sm:w-auto"
            onClick={() => setEmailOpen(true)}
          >
            {t('invoicePrint.sendEmail')}
          </Button>
          {shareAvailable && (
            <Button
              type="button"
              variant="secondary"
              fullWidth
              className="sm:w-auto"
              leftIcon={<Share2 size={16} aria-hidden="true" />}
              loading={sharing}
              disabled={sharing}
              onClick={() => void shareInvoicePdf()}
            >
              {t('doc.sharePdf')}
            </Button>
          )}
        </div>
        <SignatureModeToggle
          value={signatureMode}
          onChange={setSignatureMode}
          hasSignature={Boolean(data.signature)}
        />
        <p className="rounded border border-line bg-surface px-3 py-2 text-xs text-muted">
          {t('invoicePrint.hint')}
        </p>
        {incomplete && (
          <div
            role="status"
            className="rounded border border-warn/30 bg-warn-soft px-3 py-2 text-sm text-warn"
          >
            {t('invoicePrint.incomplete')}
            {isMainAdmin && (
              <Link
                to="/admin/settings"
                className="ml-2 font-medium underline"
              >
                {t('invoicePrint.openSettings')}
              </Link>
            )}
          </div>
        )}
      </div>

      <DocumentFrame>
        <InvoiceDocument data={data} signatureMode={signatureMode} />
      </DocumentFrame>

      <EmailShareDialog
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        subject={emailSubject}
        body={emailBody}
        fetchPdf={() =>
          api.download(`/invoices/${id}/export`, {
            format: 'pdf',
            signature: signatureMode,
          })
        }
      />
    </div>
  );
}
