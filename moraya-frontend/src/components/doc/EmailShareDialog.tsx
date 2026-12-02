import { useEffect, useState } from 'react';
import { Download, Mail, Share2 } from 'lucide-react';
import { friendlyError } from '../../api/errors';
import { useT } from '../../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { buildMailto, canShareFiles, downloadBlob, shareFile } from '../../lib/share';

export interface PdfDownload {
  blob: Blob;
  filename: string;
}

interface EmailShareDialogProps {
  open: boolean;
  onClose: () => void;
  subject: string;
  body: string;
  to?: string;
  fetchPdf?: () => Promise<PdfDownload>;
}

type ActiveAction = 'download' | 'share' | null;

export function EmailShareDialog({
  open,
  onClose,
  subject,
  body,
  to = '',
  fetchPdf,
}: EmailShareDialogProps) {
  const { t } = useT();
  const [recipient, setRecipient] = useState(to);
  const [emailSubject, setEmailSubject] = useState(subject);
  const [emailBody, setEmailBody] = useState(body);
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [error, setError] = useState('');
  const shareAvailable = canShareFiles();

  useEffect(() => {
    if (open) {
      setRecipient(to);
      setEmailSubject(subject);
      setEmailBody(body);
      setError('');
      setActiveAction(null);
    }
  }, [open, to, subject, body]);

  function openEmailApp() {
    setError('');
    window.location.href = buildMailto({
      to: recipient,
      subject: emailSubject,
      body: emailBody,
    });
  }

  async function downloadPdf() {
    if (!fetchPdf) return;
    setActiveAction('download');
    setError('');
    try {
      const result = await fetchPdf();
      downloadBlob(result.blob, result.filename);
    } catch (cause) {
      setError(friendlyError(cause, t));
    } finally {
      setActiveAction(null);
    }
  }

  async function sharePdf() {
    if (!fetchPdf || !shareAvailable) return;
    setActiveAction('share');
    setError('');
    try {
      const result = await fetchPdf();
      const file = new File([result.blob], result.filename, { type: 'application/pdf' });
      await shareFile(file, emailSubject || t('doc.shareTitle'), emailBody);
    } catch (cause) {
      setError(friendlyError(cause, t));
    } finally {
      setActiveAction(null);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('doc.emailShareTitle')}
      size="md"
      footer={<Button variant="secondary" onClick={onClose}>{t('common.close')}</Button>}
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="doc-email-to" className="mb-1 block text-sm font-medium text-ink">{t('doc.toEmail')}</label>
          <input
            id="doc-email-to"
            type="email"
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
            placeholder={t('doc.emailOptional')}
            className="min-h-11 w-full rounded border border-line bg-surface px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <div>
          <label htmlFor="doc-email-subject" className="mb-1 block text-sm font-medium text-ink">{t('doc.subject')}</label>
          <textarea
            id="doc-email-subject"
            rows={2}
            value={emailSubject}
            onChange={(event) => setEmailSubject(event.target.value)}
            className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <div>
          <label htmlFor="doc-email-body" className="mb-1 block text-sm font-medium text-ink">{t('doc.message')}</label>
          <textarea
            id="doc-email-body"
            rows={5}
            value={emailBody}
            onChange={(event) => setEmailBody(event.target.value)}
            className="w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <p className="text-xs leading-relaxed text-muted">{t('doc.emailAttachmentNote')}</p>
        {error && <p role="alert" className="rounded border border-bad bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
        <div className="grid gap-2 sm:grid-cols-3">
          <Button
            variant="primary"
            fullWidth
            leftIcon={<Mail size={16} aria-hidden="true" />}
            onClick={openEmailApp}
            disabled={activeAction !== null}
          >
            {t('doc.openEmailApp')}
          </Button>
          {fetchPdf && (
            <Button
              variant="secondary"
              fullWidth
              leftIcon={<Download size={16} aria-hidden="true" />}
              loading={activeAction === 'download'}
              disabled={activeAction !== null}
              onClick={() => void downloadPdf()}
            >
              {t('doc.downloadPdf')}
            </Button>
          )}
          {fetchPdf && shareAvailable && (
            <Button
              variant="secondary"
              fullWidth
              leftIcon={<Share2 size={16} aria-hidden="true" />}
              loading={activeAction === 'share'}
              disabled={activeAction !== null}
              onClick={() => void sharePdf()}
            >
              {t('doc.sharePdf')}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}