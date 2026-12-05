import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { api } from '../../../api/client';
import type { AuditItem, Permission } from '../../../api/types';
import { useAuth } from '../../../api/session';
import { useT } from '../../../i18n';
import { formatDate, formatDateTime, formatMoney } from '../../../lib/format';
import { PageHeader } from '../../../components/data/PageHeader';
import { KeyValueList } from '../../../components/data/KeyValueList';
import { Section } from '../../../components/data/Section';
import { ErrorState, SkeletonBlock } from '../../../components/data/States';

const SENSITIVE_PREFIXES = ['aadhaar', 'password', 'token'];

const RECORD_PATHS: Record<string, string> = {
  EMPLOYEE: '/admin/employees/',
  SITE: '/admin/sites/',
  WORK_ENTRY: '/admin/work/',
  EXPENSE: '/admin/expenses/',
  INCOME: '/admin/income/',
  SALARY: '/admin/salary/',
  INVOICE: '/admin/invoices/',
  USER: '/admin/users/',
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value) as unknown;

  return prototype === Object.prototype || prototype === null;
}

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();

  return SENSITIVE_PREFIXES.some((prefix) =>
    normalized.startsWith(prefix),
  );
}

function humanise(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
}

function compactValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }

  if (typeof value === 'object') {
    let serialized = '';

    try {
      serialized = JSON.stringify(value) ?? String(value);
    } catch {
      serialized = '[Object]';
    }

    return serialized.length > 200
      ? `${serialized.slice(0, 197)}…`
      : serialized;
  }

  return String(value);
}

function canOpenRecord(
  entityType: string,
  can: (...permissions: Permission[]) => boolean,
  isMainAdmin: boolean,
): boolean {
  switch (entityType) {
    case 'EMPLOYEE':
      return can('employee_management');

    case 'SITE':
      return true;

    case 'WORK_ENTRY':
    case 'EXPENSE':
      return can('work_expense_view', 'verification');

    case 'INCOME':
      return can('income_management');

    case 'SALARY':
      return can('salary_management');

    case 'INVOICE':
      return can('billing_management');

    case 'USER':
      return isMainAdmin;

    default:
      return false;
  }
}

export function AuditLogDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();

  const { t } = useT();
  const { can, isMainAdmin } = useAuth();

  const auditQuery = useQuery({
    queryKey: ['audit', 'detail', id],
    queryFn: () => api.get<AuditItem>(`/audit-logs/${id}`),
    enabled: Boolean(id),
  });

  const item = auditQuery.data;

  const actionKey = item ? `audit.action.${item.action}` : '';

  const translatedAction = item
    ? t(actionKey) === actionKey
      ? humanise(item.action)
      : t(actionKey)
    : '';

  const entityKey = item ? `audit.entity.${item.entityType}` : '';

  const entityLabel = item
    ? t(entityKey) === entityKey
      ? item.entityType
      : t(entityKey)
    : '';

  const recordPath = item
    ? RECORD_PATHS[item.entityType]
    : undefined;

  const showRecordLink = Boolean(
    item &&
      recordPath &&
      canOpenRecord(item.entityType, can, isMainAdmin),
  );

  const oldObject = isPlainObject(item?.oldValue)
    ? item.oldValue
    : {};

  const newObject = isPlainObject(item?.newValue)
    ? item.newValue
    : {};

  const fields = [
    ...new Set([
      ...Object.keys(oldObject),
      ...Object.keys(newObject),
    ]),
  ]
    .filter((key) => !isSensitiveKey(key))
    .sort();

  const hasChanges = fields.length > 0;

  const renderFieldValue = (key: string, value: unknown) => {
    if (value === null || value === undefined) {
      return '—';
    }

    if (
      (key.endsWith('Paise') || key.endsWith('paise')) &&
      typeof value === 'number' &&
      Number.isFinite(value)
    ) {
      return formatMoney(value);
    }

    if (key.endsWith('Date') && typeof value === 'string') {
      return formatDate(value);
    }

    if (key === 'status' && typeof value === 'string') {
      const statusKey = `status.${value}`;

      return t(statusKey) === statusKey
        ? value
        : t(statusKey);
    }

    return compactValue(value);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('auditDetails.title')}
        backTo="/admin/audit"
      />

      {auditQuery.isLoading && (
        <div className="space-y-3 rounded-lg border border-line bg-surface p-4">
          <SkeletonBlock h="h-5" w="w-2/3" />
          <SkeletonBlock h="h-4" w="w-1/3" />
          <SkeletonBlock h="h-24" />
        </div>
      )}

      {auditQuery.error && (
        <ErrorState
          error={auditQuery.error}
          onRetry={() => {
            void auditQuery.refetch();
          }}
        />
      )}

      {item && (
        <>
          <Section>
            <h2 className="text-base font-semibold leading-6 text-ink">
              {item.summary}
            </h2>

            <p className="mt-2 text-sm text-muted">
              {formatDateTime(item.createdAt)}
            </p>

            <div className="mt-4">
              <KeyValueList
                items={[
                  {
                    label: t('auditDetails.fields.who'),
                    value: item.actor?.name ?? t('auditDetails.system'),
                  },
                  {
                    label: t('auditDetails.fields.when'),
                    value: formatDateTime(item.createdAt),
                  },
                  {
                    label: t('auditDetails.fields.action'),
                    value: translatedAction,
                  },
                  {
                    label: t('auditDetails.fields.type'),
                    value: entityLabel,
                  },
                  {
                    label: t('auditDetails.fields.record'),
                    value:
                      showRecordLink && recordPath ? (
                        <Link
                          className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
                          to={`${recordPath}${encodeURIComponent(item.entityId)}`}
                        >
                          {item.entityId}
                          <ArrowUpRight
                            size={14}
                            aria-hidden="true"
                          />
                        </Link>
                      ) : (
                        <span className="font-mono text-xs text-muted">
                          {item.entityId}
                        </span>
                      ),
                  },
                  {
                    label: t('auditDetails.fields.reason'),
                    value: item.reason,
                  },
                ]}
              />
            </div>
          </Section>

          <Section title={t('auditDetails.changes')}>
            {hasChanges ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-page text-xs text-muted">
                      <th className="px-3 py-2 font-medium">
                        {t('auditDetails.field')}
                      </th>
                      <th className="px-3 py-2 font-medium">
                        {t('auditDetails.before')}
                      </th>
                      <th className="px-3 py-2 font-medium">
                        {t('auditDetails.after')}
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {fields.map((key) => {
                      const before = oldObject[key];
                      const after = newObject[key];

                      const changed =
                        JSON.stringify(before) !==
                        JSON.stringify(after);

                      const labelKey = `auditDetails.field.${key}`;

                      const label =
                        t(labelKey) === labelKey
                          ? humanise(key)
                          : t(labelKey);

                      return (
                        <tr
                          key={key}
                          className={`border-b border-line last:border-0 ${
                            changed ? 'bg-info-soft' : ''
                          }`}
                        >
                          <th
                            scope="row"
                            className="px-3 py-3 font-medium text-ink"
                          >
                            {label}
                          </th>

                          <td className="max-w-[260px] break-words px-3 py-3 text-muted">
                            <span
                              className={
                                typeof before === 'object' &&
                                before !== null
                                  ? 'font-mono text-xs'
                                  : ''
                              }
                            >
                              {renderFieldValue(key, before)}
                            </span>
                          </td>

                          <td className="max-w-[260px] break-words px-3 py-3 text-ink">
                            <span
                              className={
                                typeof after === 'object' &&
                                after !== null
                                  ? 'font-mono text-xs'
                                  : ''
                              }
                            >
                              {renderFieldValue(key, after)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-4 text-sm text-muted">
                {t('auditDetails.none')}
              </p>
            )}
          </Section>
        </>
      )}
    </div>
  );
}