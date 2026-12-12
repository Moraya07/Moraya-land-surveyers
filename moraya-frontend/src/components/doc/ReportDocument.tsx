import type { Company, ReportColumn, ReportResult } from '../../api/types';
import { useT } from '../../i18n';
import { formatBillAmount, formatBillDate, formatDateTime } from '../../lib/format';
import { formatEmployeeCode } from '../../lib/employeeCode';
import { BillBank, BillFooter, BillLetterhead, BillSignature, companyNameOf, hasValue } from './BillParts';

interface ReportDocumentProps {
  result: ReportResult;
  company: Company | null;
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
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatBillDate(value) : value;
}

/** Local calendar date of an ISO date-time, as dd-mm-yyyy. */
function billDateOf(isoDateTime: string): string {
  const date = new Date(isoDateTime);

  if (Number.isNaN(date.getTime())) return '';

  const pad = (n: number) => String(n).padStart(2, '0');

  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
}

/** Short, fixed-format values (dates, statuses, numbers like WRK/26-27/106) must not wrap. */
function isNoWrapColumn(column: ReportColumn): boolean {
  return column.type === 'date' || column.type === 'status' || /No$/.test(column.key);
}

function isNumeric(column: ReportColumn): boolean {
  return column.align === 'right' || column.type === 'money' || column.type === 'number';
}

/**
 * The ONE printable template used by every report (screen, print and, later, PDF / Excel).
 * Drawn like the "BILL 1" sheet of INVOICE_MS_25.xlsx (see BILL_SPEC.md):
 * letterhead -> title box -> details block (period, subject, filters, date) ->
 * bordered table with a boxed total row -> summary boxes -> notes ->
 * signature -> bank details -> footer. Letterhead, signature, bank and footer are
 * the same parts the invoice uses (BillParts.tsx). Report names and column labels
 * stay translated; the fixed labels of the sheet (BANK DETAILS, Email Id- ...) stay English.
 * Money is shown as on the sheet: plain digits, no thousands separator, no currency sign.
 */
export function ReportDocument({ result, company }: ReportDocumentProps) {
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
    if (column.type === 'money') return formatBillAmount(Number(value));
    if (column.type === 'number') return Number(value).toLocaleString('en-IN');
    if (column.type === 'date' && typeof value === 'string') return displayDate(value);
    if (column.type === 'status') return statusValue(String(value));
    return String(value);
  };
  const summaryEntries = Object.entries(result.totals).filter(
    ([key]) => !result.columns.some((column) => column.key === key),
  );
  const renderSummaryValue = (key: string, value: number) =>
    key.endsWith('Paise') ? formatBillAmount(value) : value.toLocaleString('en-IN');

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
  const subjectLabel = (key: string) => {
    const translated = t(`doc.subject.${key}`);
    return translated === `doc.subject.${key}` ? humanise(key) : translated;
  };

  // Period is the first line of the details block and ids are internal, so only the
  // filters a reader cares about (client, designation, status...) are listed.
  const hiddenFilters = new Set(['period', 'from', 'to', 'label', 'employeeId', 'siteId']);
  const filters = Object.entries(result.filters)
    .filter(
      (entry): entry is [string, string] =>
        !hiddenFilters.has(entry[0]) && typeof entry[1] === 'string' && entry[1].trim().length > 0,
    )
    .map(([key, value]): [string, string] => [humanise(key), value]);

  const detailLines: Array<[string, string]> = [
    [t('doc.invoice.period'), result.period.label],
    ...subjectEntries.map(([key, value]): [string, string] => [subjectLabel(key), value]),
    ...filters,
  ];

  const hasTotalsRow =
    result.rows.length > 0 &&
    result.columns.some((column) => Object.prototype.hasOwnProperty.call(result.totals, column.key));
  const sheetCompany = result.company ?? company;
  const wide = result.columns.length > 6;

  return (
    <div className={wide ? 'bill bill-report bill-report-wide' : 'bill bill-report'}>
      <BillLetterhead company={sheetCompany} />

      <div className="bill-title">
        <span>{title}</span>
        <span className="bill-tag">{result.official ? t('doc.invoice.official') : t('doc.invoice.notOfficial')}</span>
      </div>

      <div className="bill-info keep-together">
        <div className="bill-info-lines">
          {detailLines.map(([label, value], index) => (
            <div key={`${label}-${index}`} className="bill-info-line">
              <span className="bill-info-label">{label}:</span>
              <span className="bill-info-value">{value}</span>
            </div>
          ))}
        </div>
        <div className="bill-info-right">
          <div>Date-{billDateOf(result.generatedAt)}</div>
          <div className="bill-info-time">{formatDateTime(result.generatedAt)}</div>
        </div>
      </div>

      <table className="bill-rtable">
        <thead>
          <tr>
            {result.columns.map((column) => (
              <th key={column.key}>{columnLabel(column)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.length === 0 ? (
            <tr><td colSpan={Math.max(result.columns.length, 1)} className="bill-empty">{t('doc.noRecords')}</td></tr>
          ) : (
            result.rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                {result.columns.map((column) => (
                  <td
                    key={column.key}
                    className={
                      isNumeric(column)
                        ? 'bill-num'
                        : column.align === 'center'
                          ? 'bill-ctr'
                          : isNoWrapColumn(column)
                            ? 'bill-nowrap'
                            : 'bill-text'
                    }
                  >
                    {formatCell(column, row[column.key] ?? null)}
                  </td>
                ))}
              </tr>
            ))
          )}
          {hasTotalsRow && (
            <tr className="bill-rtotal">
              {result.columns.map((column, index) => {
                const value = result.totals[column.key];
                return (
                  <td key={column.key} className={isNumeric(column) ? 'bill-num' : 'bill-text'}>
                    {value === undefined ? (index === 0 ? t('doc.invoice.total') : '') : formatCell(column, value)}
                  </td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>

      {summaryEntries.length > 0 && (
        <section className="bill-box keep-together">
          <div className="bill-box-title">{t('doc.invoice.summary')}</div>
          {summaryEntries.map(([key, value]) => (
            <div key={key} className="bill-box-row"><span>{summaryLabel(key)}</span><strong>{renderSummaryValue(key, value)}</strong></div>
          ))}
        </section>
      )}

      {result.pending && Object.keys(result.pending).length > 0 && (
        <section className="bill-box bill-box-pending keep-together">
          <div className="bill-box-title">{t('doc.invoice.pending')} ({t('doc.pendingNotIncluded')})</div>
          {Object.entries(result.pending).map(([key, value]) => (
            <div key={key} className="bill-box-row"><span>{summaryLabel(key)}</span><strong>{renderSummaryValue(key, value)}</strong></div>
          ))}
        </section>
      )}

      {result.notes.length > 0 && (
        <ul className="bill-notes">
          {result.notes.map((note, index) => <li key={`note-${index}`}>{note}</li>)}
        </ul>
      )}

      {/* Signature, bank details and footer move to the next page together (as in the PDF), never cut. */}
      <div className="bill-end keep-together">
        <BillSignature label={companyNameOf(sheetCompany)} signature={result.signature} />
        {result.bank && <BillBank bank={result.bank} />}
        <BillFooter note={result.contactNote} email={hasValue(sheetCompany?.email) ? sheetCompany?.email : null} />
      </div>
    </div>
  );
}
