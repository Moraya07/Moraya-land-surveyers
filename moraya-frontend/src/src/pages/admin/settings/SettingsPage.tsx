
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';

import { api } from '../../../api/client';
import type { Bank, Company, InvoiceSettings } from '../../../api/types';
import { useT } from '../../../i18n';
import { invalidate } from '../../../api/invalidate';

import { PageHeader } from '../../../components/data/PageHeader';
import { Section } from '../../../components/data/Section';
import {
  ErrorState,
  SkeletonBlock,
} from '../../../components/data/States';
import { Tabs } from '../../../components/data/Tabs';

import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/fields/FormField';
import { TextInput } from '../../../components/ui/fields/TextInput';
import { Textarea } from '../../../components/ui/fields/Textarea';

import { Letterhead } from '../../../components/doc/Letterhead';
import { useToast } from '../../../components/ui/Toast';

interface SettingsResponse {
  company: Company;
  bank: Bank;
  invoice: InvoiceSettings;
}

const companySchema = z.object({
  name: z.string().trim().min(2).max(100),
  servicesLine: z.string().trim().max(200),
  address: z.string().trim().max(300),
  mobiles: z
    .array(
      z.string().regex(
        /^\d{10}$/,
        'Enter a 10-digit mobile number.',
      ),
    )
    .min(1)
    .max(4),
  pan: z.string().trim().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/),
  email: z.string().trim().email(),
  gstin: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === '' ||
        /^(?:[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])$/.test(
          value,
        ),
      'Enter a valid GSTIN.',
    ),
});

const bankSchema = z.object({
  accountHolder: z.string().trim().min(2).max(100),
  bankName: z.string().trim().min(2).max(100),
  accountNumber: z.string().trim().regex(/^\d{9,18}$/),
  ifsc: z.string().trim().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),
  branch: z.string().trim().max(100),
  upiId: z.string().trim().max(60),
});

const invoiceSchema = z.object({
  prefix: z.string().trim().regex(/^[A-Z]{2,6}$/),
  contactNote: z.string().trim().max(300),
  signatoryLabel: z.string().trim().max(80),
});

type CompanyForm = z.infer<typeof companySchema>;
type BankForm = z.infer<typeof bankSchema>;
type InvoiceForm = z.infer<typeof invoiceSchema>;

const emptySettings: SettingsResponse = {
  company: {
    name: 'MORAYA LAND SURVEYORS',
    servicesLine: '',
    address: '',
    mobiles: [],
    pan: '',
    email: '',
    gstin: null,
  },
  bank: {
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    branch: '',
    upiId: null,
  },
  invoice: {
    prefix: 'MS',
    contactNote: '',
    signatoryLabel: '',
  },
};

export function SettingsPage() {
  const { t } = useT();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [tab, setTab] = useState('company');

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<SettingsResponse>('/settings'),
  });

  const settings = settingsQuery.data ?? emptySettings;

  const companyForm = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      ...emptySettings.company,
      gstin: '',
    },
  });

  const mobileValues = companyForm.watch('mobiles') ?? [];

  const bankForm = useForm<BankForm>({
    resolver: zodResolver(bankSchema),
    defaultValues: {
      ...emptySettings.bank,
      accountNumber: '',
      upiId: '',
    },
  });

  const invoiceForm = useForm<InvoiceForm>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: emptySettings.invoice,
  });

  const [maskedAccount, setMaskedAccount] = useState('');

  useEffect(() => {
    if (!settingsQuery.data) return;

    companyForm.reset({
      ...settings.company,
      mobiles: settings.company.mobiles.length
        ? settings.company.mobiles
        : [''],
      gstin: settings.company.gstin ?? '',
    });

    bankForm.reset({
      ...settings.bank,
      accountNumber: '',
      upiId: settings.bank.upiId ?? '',
    });

    setMaskedAccount(settings.bank.accountNumber);

    invoiceForm.reset(settings.invoice);
  }, [
    settingsQuery.data,
    settings.company,
    settings.bank,
    settings.invoice,
    companyForm,
    bankForm,
    invoiceForm,
  ]);

  const previewCompany = companyForm.watch();

  const preview = useMemo<Company>(
    () => ({
      ...previewCompany,
      gstin: previewCompany.gstin || null,
    }),
    [previewCompany],
  );

  const mobileErrors = companyForm.formState.errors.mobiles;

  const saveCompany = companyForm.handleSubmit(async (values) => {
    try {
      await api.put<Company>('/settings/company', {
        ...values,
        mobiles: values.mobiles.map((value) =>
          value.replace(/^\+91/, ''),
        ),
        gstin: values.gstin || null,
      });

      await invalidate(
        queryClient,
        'settings',
        'invoice-print',
      );

      toast.success(t('settings.savedCompany'));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('settings.saveError'),
      );
    }
  });

  const saveBank = bankForm.handleSubmit(async (values) => {
    try {
      await api.put<Bank>('/settings/bank', {
        ...values,
        accountNumber: values.accountNumber,
        upiId: values.upiId || null,
      });

      await invalidate(
        queryClient,
        'settings',
        'invoice-print',
      );

      setMaskedAccount(
        `XXXX${values.accountNumber.slice(-4)}`,
      );

      bankForm.reset({
        ...values,
        accountNumber: '',
      });

      toast.success(t('settings.savedBank'));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('settings.saveError'),
      );
    }
  });

  const saveInvoice = invoiceForm.handleSubmit(async (values) => {
    try {
      await api.put<InvoiceSettings>(
        '/settings/invoice',
        values,
      );

      await invalidate(
        queryClient,
        'settings',
        'invoice-print',
      );

      toast.success(t('settings.savedInvoice'));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('settings.saveError'),
      );
    }
  });

  const incomplete =
    !settings.company.pan.trim() ||
    !settings.company.address.trim() ||
    !settings.bank.accountNumber.trim();

  return (
    <div className="space-y-5">
      <PageHeader title={t('settings.title')} />

      {settingsQuery.isLoading && (
        <Section>
          <div className="space-y-4">
            <SkeletonBlock h="h-5" w="w-1/3" />
            <SkeletonBlock h="h-11" />
            <SkeletonBlock h="h-11" />
            <SkeletonBlock h="h-11" />
          </div>
        </Section>
      )}

      {settingsQuery.error && (
        <ErrorState
          error={settingsQuery.error}
          onRetry={() => {
            void settingsQuery.refetch();
          }}
        />
      )}

      {settingsQuery.data && (
        <>
          {incomplete && (
            <div
              role="status"
              className="rounded-lg border border-warn bg-warn-soft px-4 py-3 text-sm text-ink"
            >
              {t('settings.incomplete')}
            </div>
          )}

          <Tabs
            value={tab}
            onChange={setTab}
            ariaLabel={t('settings.tabs.label')}
            tabs={[
              {
                key: 'company',
                label: t('settings.tabs.company'),
              },
              {
                key: 'bank',
                label: t('settings.tabs.bank'),
              },
              {
                key: 'invoice',
                label: t('settings.tabs.invoice'),
              },
            ]}
          />

          {tab === 'company' && (
            <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.85fr)]">
              <Section title={t('settings.tabs.company')}>
                <form
                  onSubmit={(event) => {
                    void saveCompany(event);
                  }}
                  className="space-y-4"
                  noValidate
                >
                  <FormField
                    label={t('settings.company.name')}
                    htmlFor="company-name"
                    required
                    error={companyForm.formState.errors.name?.message}
                  >
                    <TextInput
                      id="company-name"
                      maxLength={100}
                      {...companyForm.register('name')}
                      invalid={Boolean(
                        companyForm.formState.errors.name,
                      )}
                    />
                  </FormField>

                  <FormField
                    label={t('settings.company.servicesLine')}
                    htmlFor="company-services"
                    hint={t('settings.company.servicesHint')}
                  >
                    <TextInput
                      id="company-services"
                      maxLength={200}
                      {...companyForm.register('servicesLine')}
                    />
                  </FormField>

                  <FormField
                    label={t('settings.company.address')}
                    htmlFor="company-address"
                    required
                    error={companyForm.formState.errors.address?.message}
                  >
                    <Textarea
                      id="company-address"
                      maxLength={300}
                      rows={3}
                      {...companyForm.register('address')}
                      invalid={Boolean(
                        companyForm.formState.errors.address,
                      )}
                    />
                  </FormField>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-ink">
                        {t('settings.company.mobiles')}
                      </span>

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={mobileValues.length >= 4}
                        onClick={() =>
                          companyForm.setValue(
                            'mobiles',
                            [...mobileValues, ''],
                            { shouldDirty: true },
                          )
                        }
                        leftIcon={<Plus size={15} />}
                      >
                        {t('settings.company.addNumber')}
                      </Button>
                    </div>

                    {mobileValues.map((_, index) => (
                      <div
                        key={index}
                        className="flex items-start gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <TextInput
                            aria-label={`${t('settings.company.mobiles')} ${index + 1}`}
                            inputMode="numeric"
                            maxLength={10}
                            placeholder="10-digit mobile number"
                            {...companyForm.register(
                              `mobiles.${index}`,
                            )}
                            onChange={(event) => {
                              const value = event.currentTarget.value
                                .replace(/\D/g, '')
                                .replace(/^91(?=\d{10}$)/, '')
                                .slice(0, 10);

                              companyForm.setValue(
                                `mobiles.${index}`,
                                value,
                                {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                },
                              );
                            }}
                            invalid={Boolean(
                              mobileErrors?.[index],
                            )}
                          />

                          {mobileErrors?.[index]?.message && (
                            <p className="mt-1 text-xs text-bad">
                              {mobileErrors[index]?.message}
                            </p>
                          )}
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('settings.company.removeNumber')}
                          disabled={mobileValues.length <= 1}
                          onClick={() => {
                            const nextMobiles = mobileValues.filter(
                              (_, mobileIndex) => mobileIndex !== index,
                            );
                            companyForm.setValue('mobiles', nextMobiles, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          }}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      label={t('settings.company.pan')}
                      htmlFor="company-pan"
                      required
                      error={companyForm.formState.errors.pan?.message}
                    >
                      <TextInput
                        id="company-pan"
                        maxLength={10}
                        autoCapitalize="characters"
                        {...companyForm.register('pan', {
                          onChange: (event) =>
                            companyForm.setValue(
                              'pan',
                              event.currentTarget.value.toUpperCase(),
                              { shouldDirty: true },
                            ),
                        })}
                      />
                    </FormField>

                    <FormField
                      label={t('settings.company.email')}
                      htmlFor="company-email"
                      required
                      error={companyForm.formState.errors.email?.message}
                    >
                      <TextInput
                        id="company-email"
                        type="email"
                        {...companyForm.register('email')}
                      />
                    </FormField>
                  </div>

                  <FormField
                    label={t('settings.company.gstin')}
                    htmlFor="company-gstin"
                    hint={t('settings.company.gstinHint')}
                    error={companyForm.formState.errors.gstin?.message}
                  >
                    <TextInput
                      id="company-gstin"
                      maxLength={15}
                      autoCapitalize="characters"
                      {...companyForm.register('gstin', {
                        onChange: (event) =>
                          companyForm.setValue(
                            'gstin',
                            event.currentTarget.value.toUpperCase(),
                            { shouldDirty: true },
                          ),
                      })}
                    />
                  </FormField>

                  <div className="flex justify-end border-t border-line pt-4">
                    <Button
                      type="submit"
                      loading={companyForm.formState.isSubmitting}
                    >
                      {t('common.save')}
                    </Button>
                  </div>
                </form>
              </Section>

              <Section title={t('settings.preview')}>
                <div className="rounded border border-line bg-page p-4 sm:p-6">
                  <Letterhead company={preview} />
                </div>
              </Section>
            </div>
          )}

          {tab === 'bank' && (
            <Section title={t('settings.tabs.bank')}>
              <form
                onSubmit={(event) => {
                  void saveBank(event);
                }}
                className="max-w-2xl space-y-4"
                noValidate
              >
                <FormField
                  label={t('settings.bank.accountHolder')}
                  htmlFor="bank-holder"
                  required
                  error={bankForm.formState.errors.accountHolder?.message}
                >
                  <TextInput
                    id="bank-holder"
                    maxLength={100}
                    {...bankForm.register('accountHolder')}
                  />
                </FormField>

                <FormField
                  label={t('settings.bank.bankName')}
                  htmlFor="bank-name"
                  required
                  error={bankForm.formState.errors.bankName?.message}
                >
                  <TextInput
                    id="bank-name"
                    maxLength={100}
                    {...bankForm.register('bankName')}
                  />
                </FormField>

                <FormField
                  label={t('settings.bank.accountNumber')}
                  htmlFor="bank-account"
                  required
                  error={bankForm.formState.errors.accountNumber?.message}
                  hint={
                    maskedAccount
                      ? t('settings.bank.maskedHint', {
                          account: maskedAccount,
                        })
                      : t('settings.bank.accountHint')
                  }
                >
                  <TextInput
                    id="bank-account"
                    type="text"
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={18}
                    placeholder={
                      maskedAccount ||
                      t('settings.bank.accountHint')
                    }
                    {...bankForm.register('accountNumber', {
                      onChange: (event) =>
                        bankForm.setValue(
                          'accountNumber',
                          event.currentTarget.value
                            .replace(/\D/g, '')
                            .slice(0, 18),
                          { shouldDirty: true },
                        ),
                    })}
                  />
                </FormField>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label={t('settings.bank.ifsc')}
                    htmlFor="bank-ifsc"
                    required
                    error={bankForm.formState.errors.ifsc?.message}
                  >
                    <TextInput
                      id="bank-ifsc"
                      maxLength={11}
                      autoCapitalize="characters"
                      {...bankForm.register('ifsc', {
                        onChange: (event) =>
                          bankForm.setValue(
                            'ifsc',
                            event.currentTarget.value.toUpperCase(),
                            { shouldDirty: true },
                          ),
                      })}
                    />
                  </FormField>

                  <FormField
                    label={t('settings.bank.branch')}
                    htmlFor="bank-branch"
                    error={bankForm.formState.errors.branch?.message}
                  >
                    <TextInput
                      id="bank-branch"
                      maxLength={100}
                      {...bankForm.register('branch')}
                    />
                  </FormField>
                </div>

                <FormField
                  label={t('settings.bank.upiId')}
                  htmlFor="bank-upi"
                  error={bankForm.formState.errors.upiId?.message}
                >
                  <TextInput
                    id="bank-upi"
                    maxLength={60}
                    {...bankForm.register('upiId')}
                  />
                </FormField>

                <div className="flex justify-end border-t border-line pt-4">
                  <Button
                    type="submit"
                    loading={bankForm.formState.isSubmitting}
                  >
                    {t('common.save')}
                  </Button>
                </div>
              </form>
            </Section>
          )}

          {tab === 'invoice' && (
            <Section title={t('settings.tabs.invoice')}>
              <form
                onSubmit={(event) => {
                  void saveInvoice(event);
                }}
                className="max-w-2xl space-y-4"
                noValidate
              >
                <FormField
                  label={t('settings.invoice.prefix')}
                  htmlFor="invoice-prefix"
                  required
                  error={invoiceForm.formState.errors.prefix?.message}
                  hint={t('settings.invoice.prefixHint')}
                >
                  <TextInput
                    id="invoice-prefix"
                    maxLength={6}
                    autoCapitalize="characters"
                    {...invoiceForm.register('prefix', {
                      onChange: (event) =>
                        invoiceForm.setValue(
                          'prefix',
                          event.currentTarget.value.toUpperCase(),
                          { shouldDirty: true },
                        ),
                    })}
                  />
                </FormField>

                <FormField
                  label={t('settings.invoice.contactNote')}
                  htmlFor="invoice-contact"
                  error={invoiceForm.formState.errors.contactNote?.message}
                >
                  <Textarea
                    id="invoice-contact"
                    maxLength={300}
                    rows={3}
                    {...invoiceForm.register('contactNote')}
                  />
                </FormField>

                <FormField
                  label={t('settings.invoice.signatoryLabel')}
                  htmlFor="invoice-signatory"
                  error={invoiceForm.formState.errors.signatoryLabel?.message}
                >
                  <TextInput
                    id="invoice-signatory"
                    maxLength={80}
                    {...invoiceForm.register('signatoryLabel')}
                  />
                </FormField>

                <div className="flex justify-end border-t border-line pt-4">
                  <Button
                    type="submit"
                    loading={invoiceForm.formState.isSubmitting}
                  >
                    {t('common.save')}
                  </Button>
                </div>
              </form>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
