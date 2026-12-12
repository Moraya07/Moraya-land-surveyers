import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../../api/client';
import { friendlyError } from '../../../api/errors';
import { invalidate } from '../../../api/invalidate';
import type { SignatureInfo } from '../../../api/types';
import { Section } from '../../../components/data/Section';
import { SkeletonBlock } from '../../../components/data/States';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { useT } from '../../../i18n';
import { checkSignatureFile, prepareSignature } from '../../../lib/signature';

/** Signature upload with preview (Task 12). Main Admin only, like the rest of Settings. */
export function SignatureSection({ signature }: { signature: SignatureInfo | null }) {
  const { t } = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);

  const [picked, setPicked] = useState<File | null>(null);
  const [pickedUrl, setPickedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  // The saved image needs the access token, so it is fetched as a blob.
  const savedQuery = useQuery({
    queryKey: ['signature-image', signature?.updatedAt ?? null],
    enabled: signature !== null,
    queryFn: async () => URL.createObjectURL((await api.download('/signature')).blob),
    staleTime: Infinity,
    gcTime: 0,
  });

  const savedUrl = signature ? savedQuery.data ?? null : null;

  useEffect(() => {
    if (!picked) {
      setPickedUrl(null);
      return undefined;
    }

    const url = URL.createObjectURL(picked);
    setPickedUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [picked]);

  useEffect(() => {
    return () => {
      if (savedUrl) URL.revokeObjectURL(savedUrl);
    };
  }, [savedUrl]);

  function choose(file: File | undefined) {
    setError(null);

    if (!file) return;

    const check = checkSignatureFile(file);

    if (!check.ok) {
      setPicked(null);
      setError(t(check.reason === 'type' ? 'settings.signature.invalidType' : 'settings.signature.unreadable'));
      return;
    }

    setPicked(file);
  }

  function cancelPick() {
    setPicked(null);
    setError(null);

    if (fileInput.current) fileInput.current.value = '';
  }

  async function save() {
    if (!picked || busy) return;

    setBusy(true);
    setError(null);

    try {
      let blob: Blob;

      try {
        blob = await prepareSignature(picked);
      } catch {
        setError(t('settings.signature.unreadable'));
        return;
      }

      await api.uploadBytes<SignatureInfo>('PUT', '/settings/signature', blob);
      await invalidate(queryClient, 'settings', 'invoice-print');

      setPicked(null);
      toast.success(t('settings.signature.saved'));
    } catch (caught: unknown) {
      setError(friendlyError(caught, t));
    } finally {
      setBusy(false);

      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function remove() {
    setBusy(true);

    try {
      await api.delete<{ signature: null }>('/settings/signature');
      await invalidate(queryClient, 'settings', 'invoice-print');

      setConfirmRemove(false);
      toast.success(t('settings.signature.removed'));
    } catch (caught: unknown) {
      setConfirmRemove(false);
      setError(friendlyError(caught, t));
    } finally {
      setBusy(false);
    }
  }

  const shownUrl = pickedUrl ?? savedUrl;
  const loadingSaved = signature !== null && !picked && savedQuery.isLoading;

  return (
    <Section title={t('settings.signature.title')}>
      <div className="max-w-2xl space-y-4">
        <p className="text-sm text-muted">{t('settings.signature.hint')}</p>

        {error && (
          <div role="alert" className="rounded-lg border border-bad/40 bg-bad-soft px-4 py-3 text-sm text-bad">
            {error}
          </div>
        )}

        <div className="flex min-h-36 items-center justify-center rounded-lg border border-dashed border-line bg-white p-4">
          {loadingSaved && <SkeletonBlock h="h-24" w="w-48" />}

          {!loadingSaved && shownUrl && (
            <img
              src={shownUrl}
              alt={t('settings.signature.alt')}
              className="max-h-32 max-w-full object-contain"
            />
          )}

          {!loadingSaved && !shownUrl && signature && savedQuery.isError && (
            <div className="space-y-2 text-center text-sm text-muted">
              <p>{t('settings.signature.loadError')}</p>
              <Button type="button" size="sm" variant="secondary" onClick={() => void savedQuery.refetch()}>
                {t('common.retry')}
              </Button>
            </div>
          )}

          {!loadingSaved && !shownUrl && !signature && (
            <p className="text-sm text-muted">{t('settings.signature.empty')}</p>
          )}
        </div>

        {picked && <p className="text-xs text-muted">{t('settings.signature.previewNote')}</p>}

        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={t('settings.signature.choose')}
          onChange={(event) => choose(event.currentTarget.files?.[0])}
        />

        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          {picked ? (
            <>
              <Button type="button" variant="secondary" disabled={busy} onClick={cancelPick}>
                {t('common.cancel')}
              </Button>
              <Button type="button" loading={busy} onClick={() => void save()}>
                {t('settings.signature.save')}
              </Button>
            </>
          ) : (
            <>
              {signature && (
                <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirmRemove(true)}>
                  {t('common.remove')}
                </Button>
              )}
              <Button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>
                {t(signature ? 'settings.signature.change' : 'settings.signature.choose')}
              </Button>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemove}
        title={t('settings.signature.removeTitle')}
        message={t('settings.signature.removeMessage')}
        confirmLabel={t('common.remove')}
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setConfirmRemove(false)}
      />
    </Section>
  );
}
