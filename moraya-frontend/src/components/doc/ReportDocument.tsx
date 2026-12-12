import type { Company, ReportColumn, ReportResult } from '../../api/types';
import { useT } from '../../i18n';
import { formatEmployeeCode } from '../../lib/employeeCode';
import { formatDate, formatDateTime, formatInr } from '../../lib/format';
import { DocBank, DocContact, DocSignature } from './DocParts';
import { Letterhead } from './Letterhead';
import type { SignatureMode } from './SignatureModeToggle';

interface ReportDocumentProps {
  result: ReportResult;
  company: Company | null;
  /** digital (default): saved signature is printed. manual: blank line to sign by hand. */
  signatureMode?: SignatureMode;
}

function humanise(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function displayDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : value;
}

/** Short, fixed-format values (dates, statuses, numbers like WRK/26-27/106) must not wrap. */
function isNoWrapColumn(column: ReportColumn): boolean {
  return column.type === 'date' || column.type === 'status' || /No$/.test(column.key);
}

export function ReportDocument({ result, company, signatureMode = 'digital' }: ReportDocumentProps) {
  const { t } = useT();
  const reportTitle = t(`doc.report.${result.reportKey}`);
  const title = reportTitle === `doc.report.${result.reportKey}` ? result.title : reportTitle;
  const statusValue = (value: string) => {
    const translated = t(`status.${value}`);
    return translated === `status.${value}` ? value : translated;
  };
  const columnLabel = (column: ReportColumn) => {
    const translated = t(`doc.col.${column.key}`);
    return translated === `doc.col.${column.key}` ? column.label : translated;
  };
  const summaryLabel = (key: string) => {
    const translated = t(`doc.sum.${key}`);
    return translated === `doc.sum.${key}` ? humanise(key) : translated;
  };
  const formatCell = (column: ReportColumn, value: string | number | null) => {
    if (value === null || value === undefined || value === '') return '—';
    if (column.type === 'money') return `₹${formatInr(Number(value))}`;
    if (column.type === 'number') return Number(value).toLocaleString('en-IN');
    if (column.type === 'date' && typeof value === 'string') return displayDate(value);
    if (column.type === 'status') return statusValue(String(value));
    return String(value);
  };
  const summaryEntries = Object.entries(result.totals).filter(
    ([key]) => !result.columns.some((column) => column.key === key),
  );
  const renderSummaryValue = (key: string, value: number) =>
    key.endsWith('Paise') ? `₹${formatInr(value)}` : value.toLocaleString('en-IN');
  const subjectEntries: Array<[string, string]> = result.subject
    ? ([
        ['employeeName', result.subject.employeeName],
        ['employeeCode', formatEmployeeCode(result.subject.employeeCode)],
        ['designation', result.subject.designation],
        ['siteName', result.subject.siteName],
        ['siteLocation', result.subject.siteLocation],
        ['clientName', result.subject.clientName],
      ] as Array<[string, string | undefined]>).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim().length > 0,
      )
    : [];
  // Period is shown in the sub-heading and ids are internal, so only the
  // filters a reader cares about (client, designation, status...) are listed.
  const hiddenFilters = new Set(['period', 'from', 'to', 'label', 'employeeId', 'siteId']);
  const filters = Object.entries(result.filters)
    .filter(
      (entry): entry is [string, string] =>
        !hiddenFilters.has(entry[0]) && typeof entry[1] === 'string' && entry[1].trim().length > 0,
    )
    .map(([key, value]): [string, string] => [humanise(key), value]);

  const sheetCompany = result.company ?? company;
  const companyName = sheetCompany?.name?.trim() || 'MORAYA LAND SURVEYORS';

  return (
    <>
      <Letterhead company={sheetCompany} />
      <header className="doc-report-heading">
        <h1>{title}</h1>
        <span className="doc-status-tag">{result.official ? t('doc.invoice.official') : t('doc.invoice.notOfficial')}</span>
      </header>
      <div className="doc-report-subline">
        <span>{result.period.label}</span>
        <span>{t('doc.invoice.generated')} {formatDateTime(result.generatedAt)}</span>
      </div>

      {subjectEntries.length > 0 && (
        <section className="doc-report-subject keep-together">
          {subjectEntries.map(([key, value]) => (
            <div key={key}>
              <span className="doc-field-label">{t(`doc.subject.${key}`) === `doc.subject.${key}` ? humanise(key) : t(`doc.subject.${key}`)}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </section>
      )}

      {filters.length > 0 && (
        <p className="doc-report-filters">
          <strong>{t('doc.invoice.filters')}:</strong>{' '}
          {filters.map(([key, value]) => `${key}: ${value}`).join(' · ')}
        </p>
      )}

      <table className="doc-table doc-report-table">
        <thead>
          <tr>
            {result.columns.map((column) => (
              <th key={column.key} className={column.align === 'right' ? 'doc-number' : column.align === 'center' ? 'doc-center' : ''}>
                {columnLabel(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.length === 0 ? (
            <tr><td colSpan={Math.max(result.columns.length, 1)} className="doc-empty-row">{t('doc.noRecords')}</td></tr>
          ) : (
            result.rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                {result.columns.map((column) => (
                  <td
                    key={column.key}
                    className={
                      column.align === 'right' || column.type === 'money' || column.type === 'number'
                        ? 'doc-number'
                        : column.align === 'center'
                          ? 'doc-center'
                          : isNoWrapColumn(column)
                            ? 'doc-nowrap'
                            : 'doc-wrap'
                    }
                  >
                    {formatCell(column, row[column.key] ?? null)}
                  </td>
                ))}
              </tr>
            ))
          )}
          {result.rows.length > 0 && result.columns.some((column) => Object.prototype.hasOwnProperty.call(result.totals, column.key)) && (
            <tr className="doc-total-row">
              {result.columns.map((column, index) => {
                const value = result.totals[column.key];
                return (
                  <td key={column.key} className={column.align === 'right' || column.type === 'money' || column.type === 'number' ? 'doc-number' : ''}>
                    {value === undefined ? (index === 0 ? t('doc.invoice.total') : '') : formatCell(column, value)}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>

      {summaryEntries.length > 0 && (
        <section className="doc-report-summary keep-together">
          <h2>{t('doc.invoice.summary')}</h2>
          {summaryEntries.map(([key, value]) => (
            <div key={key}><span>{summaryLabel(key)}</span><strong>{renderSummaryValue(key, value)}</strong></div>
          ))}
        </section>
      )}

      {result.pending && Object.keys(result.pending).length > 0 && (
        <section className="doc-report-summary doc-pending-summary keep-together">
          <h2>{t('doc.invoice.pending')} ({t('doc.pendingNotIncluded')})</h2>
          {Object.entries(result.pending).map(([key, value]) => (
            <div key={key}><span>{summaryLabel(key)}</span><strong>{renderSummaryValue(key, value)}</strong></div>
          ))}
        </section>
      )}

      {result.notes.length > 0 && (
        <ul className="doc-notes">
          {result.notes.map((note, index) => <li key={`note-${index}`}>{note}</li>)}
        </ul>
      )}

      {/* Signature, bank details and note stay together on one page, as on the invoice. */}
      <div className="doc-report-end keep-together">
        <DocSignature company={companyName} signature={signatureMode === 'digital' ? result.signature : null} />
        <DocBank bank={result.bank} />
        <DocContact note={result.contactNote} email={sheetCompany?.email} />
      </div>

      <footer className="doc-footer">{t('doc.invoice.generated')} {formatDateTime(result.generatedAt)}</footer>
    </>
  );
}