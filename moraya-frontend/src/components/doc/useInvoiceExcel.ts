import { useCallback, useState } from 'react';
import { api } from '../../api/client';
import { friendlyError } from '../../api/errors';
import { useT } from '../../i18n';
import { downloadBlob } from '../../lib/share';
import { useToast } from '../ui/Toast';
import type { SignatureMode } from './SignatureModeToggle';

/**
 * Downloads an invoice as Excel (.xlsx). Same endpoint as the PDF
 * (/invoices/:id/export), with format=xlsx. The file name comes from the server.
 * busyId is the invoice being prepared, so each button can show its own loading state.
 */
export function useInvoiceExcel() {
  const { t } = useT();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const download = useCallback(
    async (id: string, signature: SignatureMode = 'digital') => {
      setBusyId(id);

      try {
        const result = await api.download(`/invoices/${id}/export`, {
          format: 'xlsx',
          signature,
        });

        downloadBlob(result.blob, result.filename);
        toast.success(t('doc.excelDownloaded'));
      } catch (error) {
        toast.error(friendlyError(error, t));
      } finally {
        setBusyId(null);
      }
    },
    [t, toast],
  );

  return { download, busyId };
}
