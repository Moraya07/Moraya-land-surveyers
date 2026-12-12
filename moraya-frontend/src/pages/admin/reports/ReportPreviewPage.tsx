import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';

import { useQuery } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';

import { api } from '../../../api/client';
import { friendlyError } from '../../../api/errors';
import type { ReportResult } from '../../../api/types';

import { useAuth } from '../../../api/session';
import { useT } from '../../../i18n';

import { Button } from '../../../components/ui/Button';

import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from '../../../components/data/States';

import { DocumentFrame } from '../../../components/doc/DocumentFrame';
import { ReportDocument } from '../../../components/doc/ReportDocument';
import { PrintButton } from '../../../components/doc/PrintButton';
import {
  SignatureModeToggle,
  type SignatureMode,
} from '../../../components/doc/SignatureModeToggle';
import { EmailShareDialog } from '../../../components/doc/EmailShareDialog';

import {
  downloadBlob,
  canShareFiles,
  shareFile,
} from '../../../lib/share';

import { useToast } from '../../../components/ui/Toast';

const ALLOWED_PARAMS = [
  'period',
  'from',
  'to',
  'employeeId',
  'siteId',
  'client',
  'designation',
  'status',
] as const;

type ReportParams = Record<string, string>;

function readReportParams(
  search: URLSearchParams,
): ReportParams {
  const params: ReportParams = {};

  for (const key of ALLOWED_PARAMS) {
    const value = search.get(key);

    if (value) {
      params[key] = value;
    }
  }

  return params;
}

function errorCode(error: unknown): string | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }

  return undefined;
}

export function ReportPreviewPage() {
  const { t } = useT();
  const { can } = useAuth();

  const { key = '' } = useParams<{ key: string }>();
  const [searchParams] = useSearchParams();

  const navigate = useNavigate();
  const toast = useToast();

  const [emailOpen, setEmailOpen] = useState(false);
  const [signatureMode, setSignatureMode] = useState<SignatureMode>('digital');
  const validationRedirected = useRef(false);

  const params = useMemo(
    () => readReportParams(searchParams),
    [searchParams],
  );

  const queryString = new URLSearchParams(params).toString();

  const builderUrl =
    `/admin/reports/${key}` +
    (queryString ? `?${queryString}` : '');

  const reportQuery = useQuery({
    queryKey: ['reports', 'result', key, params],
    queryFn: () =>
      api.get<ReportResult>(`/reports/${key}`, params),
    enabled: Boolean(key),
  });

  const result = reportQuery.data;

  const reportTitleKey = `doc.report.${key}`;

  const reportTitle = result
    ? t(reportTitleKey) === reportTitleKey
      ? result.title
      : t(reportTitleKey)
    : key;

  const periodLabel = result?.period.label ?? '';
  const title = `${reportTitle} ${periodLabel}`.trim();

  const canExport = can('export');
  const shareAvailable = canExport && canShareFiles();

  useEffect(() => {
    if (!result) return;

    const previousTitle = document.title;
    document.title = title;

    return () => {
      document.title = previousTitle;
    };
  }, [result, title]);

  useEffect(() => {
    if (
      errorCode(reportQuery.error) === 'VALIDATION_ERROR' &&
      !validationRedirected.current
    ) {
      validationRedirected.current = true;

      toast.info(t('reportPreview.validationRedirect'));

      navigate(builderUrl, { replace: true });
    }
  }, [
    builderUrl,
    navigate,
    reportQuery.error,
    t,
    toast,
  ]);

  async function fetchExport(format: 'pdf' | 'xlsx') {
    const resultFile = await api.download(
      `/reports/${key}/export`,
      { ...params, format, signature: signatureMode },
    );

    return resultFile;
  }

  async function downloadExport(format: 'pdf' | 'xlsx') {
    try {
      const file = await fetchExport(format);

      downloadBlob(file.blob, file.filename);
    } catch (error) {
      toast.error(friendlyError(error, t));
    }
  }

  async function sharePdf() {
    try {
      const file = await fetchExport('pdf');

      const pdf = new File(
        [file.blob],
        file.filename,
        { type: 'application/pdf' },
      );

      await shareFile(
        pdf,
        title,
        t('reportPreview.emailBody', {
          title: reportTitle,
          period: periodLabel,
        }),
      );
    } catch (error) {
      toast.error(friendlyError(error, t));
    }
  }

  if (reportQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="no-print flex gap-2">
          <SkeletonBlock h="h-11" w="w-24" />
          <SkeletonBlock h="h-11" w="w-32" />
          <SkeletonBlock h="h-11" w="w-28" />
        </div>

        <div className="mx-auto max-w-[794px] bg-white p-8">
          <SkeletonBlock h="h-16" />
          <SkeletonBlock h="h-8" w="w-1/2" className="mt-8" />
          <SkeletonBlock h="h-72" className="mt-6" />
        </div>
      </div>
    );
  }

  if (errorCode(reportQuery.error) === 'REPORT_TOO_LARGE') {
    return (
      <EmptyState
        title={t('reportPreview.tooLarge')}
        description={t('reportPreview.tooLargeHelp')}
        action={
          <Link
            to={builderUrl}
            className="text-sm font-medium text-primary underline"
          >
            {t('reportPreview.back')}
          </Link>
        }
      />
    );
  }

  if (errorCode(reportQuery.error) === 'VALIDATION_ERROR') {
    return null;
  }

  if (reportQuery.error || !result) {
    return (
      <ErrorState
        error={
          reportQuery.error ??
          new Error(t('reportPreview.notFound'))
        }
        onRetry={() => void reportQuery.refetch()}
      />
    );
  }

  const emailSubject = `${reportTitle}, ${periodLabel}`;

  const emailBody = t('reportPreview.emailBody', {
    title: reportTitle,
    period: periodLabel,
  });

  return (
    <div className="min-w-0">
      <div className="no-print sticky top-[var(--topbar-offset)] z-20 mb-3 flex flex-col gap-2 border-b border-line bg-page/95 py-3 backdrop-blur sm:flex-row sm:flex-wrap sm:items-center">
        <div className="w-full">
          <SignatureModeToggle
            value={signatureMode}
            onChange={setSignatureMode}
            hasSignature={Boolean(result.signature)}
          />
        </div>

        <Button
          variant="secondary"
          onClick={() => navigate(builderUrl)}
        >
          {t('reportPreview.back')}
        </Button>

        <PrintButton label={t('reportPreview.printSavePdf')} />

        {canExport && (
          <>
            <Button
              variant="secondary"
              onClick={() => void downloadExport('xlsx')}
            >
              {t('reportPreview.excel')}
            </Button>

            <Button
              variant="secondary"
              onClick={() => void downloadExport('pdf')}
            >
              {t('reportPreview.quickPdf')}
            </Button>
          </>
        )}

        <Button
          variant="secondary"
          onClick={() => setEmailOpen(true)}
        >
          {t('common.sendEmail')}
        </Button>

        {shareAvailable && (
          <Button
            variant="secondary"
            leftIcon={<Share2 size={16} aria-hidden="true" />}
            onClick={() => void sharePdf()}
          >
            {t('doc.sharePdf')}
          </Button>
        )}
      </div>

      <DocumentFrame landscape={result.columns.length > 6}>
        <ReportDocument
          result={result}
          company={result.company ?? null}
          signatureMode={signatureMode}
        />
      </DocumentFrame>

      <EmailShareDialog
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        subject={emailSubject}
        body={emailBody}
        fetchPdf={
          canExport
            ? () => fetchExport('pdf')
            : undefined
        }
      />
    </div>
  );
}