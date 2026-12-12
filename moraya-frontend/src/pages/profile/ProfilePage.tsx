
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, KeyRound, LogOut, Trash2 } from 'lucide-react';

import { api } from '../../api/client';
import { useAuth } from '../../api/session';
import type { Me } from '../../api/types';
import { friendlyError } from '../../api/errors';
import { Avatar } from '../../components/data/Avatar';
import { KeyValueList } from '../../components/data/KeyValueList';
import { PageHeader } from '../../components/data/PageHeader';
import { Section } from '../../components/data/Section';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SegmentedControl } from '../../components/ui/fields/SegmentedControl';
import { useToast } from '../../components/ui/Toast';
import { useT } from '../../i18n';
import { useTheme } from '../../theme/ThemeProvider';
import { isAcceptedPhotoType, prepareProfilePhoto } from '../../lib/photo';
import { formatEmployeeCode } from '../../lib/employeeCode';

export function ProfilePage() {
  const { user, isAdmin, isMainAdmin, logout, refreshMe } = useAuth();
  const { t, lang, setLang } = useT();
  const { theme, setTheme } = useTheme();
  const toast = useToast();

  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  if (!user) return null;

  const basePath = isAdmin ? '/admin' : '/worker';

  async function changeLanguage(nextLanguage: string): Promise<void> {
    if (
      (nextLanguage !== 'en' && nextLanguage !== 'mr') ||
      nextLanguage === lang ||
      preferenceBusy
    ) {
      return;
    }

    const previousLanguage = lang;
    setPreferenceBusy(true);
    setLang(nextLanguage);

    try {
      await api.patch<Me>('/me', { language: nextLanguage });
      await refreshMe();
    } catch (error: unknown) {
      setLang(previousLanguage);
      toast.error(friendlyError(error, t));
    } finally {
      setPreferenceBusy(false);
    }
  }

  async function changeTheme(nextTheme: string): Promise<void> {
    if (
      (nextTheme !== 'light' && nextTheme !== 'dark') ||
      nextTheme === theme ||
      preferenceBusy
    ) {
      return;
    }

    const previousTheme = theme;
    setPreferenceBusy(true);
    setTheme(nextTheme);

    try {
      await api.patch<Me>('/me', { theme: nextTheme });
      await refreshMe();
    } catch (error: unknown) {
      setTheme(previousTheme);
      toast.error(friendlyError(error, t));
    } finally {
      setPreferenceBusy(false);
    }
  }

  async function onPhotoChosen(file: File | undefined): Promise<void> {
    if (!file || photoBusy) return;

    if (!isAcceptedPhotoType(file)) {
      toast.error(t('profile.photo.invalidType'));
      return;
    }

    setPhotoBusy(true);

    try {
      let blob: Blob;

      try {
        blob = await prepareProfilePhoto(file);
      } catch {
        toast.error(t('profile.photo.unreadable'));
        return;
      }

      await api.uploadBytes<{ photoUpdatedAt: string }>(
        'PUT',
        '/me/photo',
        blob,
      );

      await refreshMe();
      toast.success(t('profile.photo.updated'));
    } catch (error: unknown) {
      toast.error(friendlyError(error, t));
    } finally {
      setPhotoBusy(false);

      if (fileInput.current) {
        fileInput.current.value = '';
      }
    }
  }

  async function removePhoto(): Promise<void> {
    if (photoBusy) return;

    setPhotoBusy(true);

    try {
      await api.delete<{ photoUpdatedAt: null }>('/me/photo');
      await refreshMe();
      toast.success(t('profile.photo.removed'));
    } catch (error: unknown) {
      toast.error(friendlyError(error, t));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function confirmSignOut(): Promise<void> {
    setSignOutBusy(true);

    try {
      await logout();
    } catch (error: unknown) {
      toast.error(friendlyError(error, t));
    } finally {
      setSignOutBusy(false);
      setSignOutOpen(false);
    }
  }

  const detailItems = [
    { label: t('common.name'), value: user.name },
    { label: t('profile.employeeId'), value: formatEmployeeCode(user.employeeCode) },
    { label: t('common.email'), value: user.email },
    { label: t('common.designation'), value: user.designation },
    { label: t('common.role'), value: t(`role.${user.role}`) },
  ];

  return (
    <div className="mx-auto w-full max-w-[900px] space-y-4">
      <PageHeader title={t('profile.title')} />

      <Section>
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:text-left">
          <Avatar
            name={user.name}
            employeeId={user.employeeId}
            photoVersion={user.photoUpdatedAt}
            size={72}
          />

          <div className="min-w-0 flex-1">
            <h2 className="break-words text-base font-semibold text-ink">
              {user.name}
            </h2>

            <p className="mt-1 text-sm text-muted">
              {formatEmployeeCode(user.employeeCode)}
            </p>

            <div className="mt-2 flex justify-center sm:justify-start">
              <StatusBadge kind="role" status={user.role} />
            </div>

            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) =>
                  void onPhotoChosen(event.target.files?.[0])
                }
              />

              <Button
                variant="secondary"
                size="sm"
                loading={photoBusy}
                leftIcon={<Camera size={14} aria-hidden="true" />}
                onClick={() => fileInput.current?.click()}
              >
                {user.photoUpdatedAt
                  ? t('profile.photo.change')
                  : t('profile.photo.add')}
              </Button>

              {user.photoUpdatedAt && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={photoBusy}
                  leftIcon={<Trash2 size={14} aria-hidden="true" />}
                  onClick={() => void removePhoto()}
                >
                  {t('profile.photo.remove')}
                </Button>
              )}
            </div>

            <p className="mt-2 text-xs text-muted">
              {t('profile.photo.hint')}
            </p>
          </div>
        </div>
      </Section>

      <Section title={t('profile.details')}>
        <KeyValueList items={detailItems} columns={2} />

        <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-muted">
          {t('profile.contactAdmin')}
        </p>
      </Section>

      <Section title={t('profile.preferences')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-medium text-ink">
              {t('profile.language')}
            </p>

            <SegmentedControl
              value={lang}
              onChange={(value) => void changeLanguage(value)}
              disabled={preferenceBusy}
              ariaLabel={t('profile.language')}
              options={[
                { value: 'en', label: t('common.english') },
                { value: 'mr', label: t('common.marathi') },
              ]}
            />
          </div>

          <div className="min-w-0">
            <p className="mb-2 text-sm font-medium text-ink">
              {t('profile.theme')}
            </p>

            <SegmentedControl
              value={theme}
              onChange={(value) => void changeTheme(value)}
              disabled={preferenceBusy}
              ariaLabel={t('profile.theme')}
              options={[
                { value: 'light', label: t('common.light') },
                { value: 'dark', label: t('common.dark') },
              ]}
            />
          </div>
        </div>
      </Section>

      {user.role === 'SUB_ADMIN' && (
        <Section title={t('profile.access')}>
          {user.permissions.length > 0 ? (
            <ul className="divide-y divide-line">
              {user.permissions.map((permission) => (
                <li
                  key={permission}
                  className="py-3 first:pt-0 last:pb-0"
                >
                  <p className="text-sm font-medium text-ink">
                    {t(`permission.${permission}.label`)}
                  </p>

                  <p className="mt-1 text-xs leading-5 text-muted">
                    {t(`permission.${permission}.desc`)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              {t('profile.noPermissions')}
            </p>
          )}
        </Section>
      )}

      {isMainAdmin && (
        <Section title={t('profile.access')}>
          <p className="text-sm font-medium text-ink">
            {t('profile.fullAccess')}
          </p>
        </Section>
      )}

      <Section>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Link
            to={`${basePath}/change-password`}
            className="touch inline-flex items-center justify-center gap-2 rounded border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-neutral-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <KeyRound size={16} aria-hidden="true" />
            {t('profile.changePassword')}
          </Link>

          <Button
            variant="danger"
            leftIcon={<LogOut size={16} aria-hidden="true" />}
            onClick={() => setSignOutOpen(true)}
          >
            {t('common.signOut')}
          </Button>
        </div>
      </Section>

      <ConfirmDialog
        open={signOutOpen}
        title={t('profile.signOutTitle')}
        message={t('profile.signOutConfirm')}
        confirmLabel={t('common.signOut')}
        danger
        loading={signOutBusy}
        onConfirm={() => void confirmSignOut()}
        onClose={() => setSignOutOpen(false)}
      />
    </div>
  );
}
