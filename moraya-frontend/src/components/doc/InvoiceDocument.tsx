import type { InvoicePrint } from '../../api/types';
import { useT } from '../../i18n';
import { formatDate, formatInr, todayISO } from '../../lib/format';
import { DocBank, DocContact, DocSignature } from './DocParts';
import { Letterhead } from './Letterhead';
import type { SignatureMode } from './SignatureModeToggle';

interface InvoiceDocumentProps {
  data: InvoicePrint;
  /** digital (default): saved signature is printed. manual: blank line to sign by hand. */
  signatureMode?: SignatureMode;
}

function shortDate(value: string): string {
  return formatDate(value).split(' ').slice(0, 2).join(' ');
}

export function InvoiceDocument({ data, signatureMode = 'digital' }: InvoiceDocumentProps) {
  const { t } = useT();
  const { invoice } = data;
  const label = (key: string) => t(`doc.invoice.${key}`);
  const companyName = data.company?.name?.trim() || 'MORAYA LAND SURVEYORS';

  return (
    <>
      <Letterhead company={data.company} />

      <div className="doc-invoice-heading">
        <h1>{label('invoice')}</h1>
        {invoice.status === 'DRAFT' && <span className="doc-status-tag">{label('draft')}</span>}
        {invoice.status === 'CANCELLED' && <span className="doc-status-tag">{label('cancelled')}</span>}
      </div>

      <section className="doc-invoice-meta keep-together">
        <div className="doc-meta-block">
          <div className="doc-field-label">{label('to')}</div>
          <div className="doc-field-value">{data.billTo || invoice.clientName || '—'}</div>
          <div className="doc-field-label doc-field-spaced">{label('site')}</div>
          <div className="doc-field-value">{data.siteLine || invoice.site.name || '—'}</div>
        </div>
        <div className="doc-meta-block doc-meta-right">
          <div><span className="doc-field-label">{label('billNo')}</span><strong>{data.invoiceNoDisplay || invoice.invoiceNo || '—'}</strong></div>
          <div><span className="doc-field-label">{label('date')}</span><strong>{formatDate(invoice.invoiceDate)}</strong></div>
          {(invoice.periodFrom || invoice.periodTo) && (
            <div>
              <span className="doc-field-label">{label('period')}</span>
              <strong>{invoice.periodFrom ? formatDate(invoice.periodFrom) : '—'} – {invoice.periodTo ? formatDate(invoice.periodTo) : '—'}</strong>
            </div>
          )}
        </div>
      </section>

      <table className="doc-table doc-invoice-table">
        <thead>
          <tr>
            <th className="doc-sr">{label('sr')}</th>
            <th>{label('description')}</th>
            <th className="doc-number">{label('qty')}</th>
            <th>{label('unit')}</th>
            <th className="doc-number">{label('rate')}</th>
            <th className="doc-number">{label('amount')}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={`${item.lineNo}-${index}`}>
              <td>{item.lineNo || index + 1}</td>
              <td className="doc-wrap">{item.description}</td>
              <td className="doc-number">{item.quantity}</td>
              <td>{item.unit || '—'}</td>
              <td className="doc-number">₹{formatInr(item.ratePaise)}</td>
              <td className="doc-number">₹{formatInr(item.amountPaise)}</td>
            </tr>
          ))}
          <tr className="doc-total-row">
            <td colSpan={5}>{label('total')}</td>
            <td className="doc-number">₹{formatInr(invoice.totalPaise)}</td>
          </tr>
        </tbody>
      </table>

      <div className="doc-amount-words keep-together">
        <strong>{label('inWords')}:</strong> {invoice.amountInWords || '—'}
      </div>

      {invoice.visitDates.length > 0 && (
        <section className="doc-visit-dates keep-together">
          <strong>{label('visitDates')} ({invoice.visitDates.length}):</strong>
          <span>{invoice.visitDates.map(shortDate).join(', ')}</span>
        </section>
      )}

      {invoice.paidPaise > 0 && (
        <section className="doc-payment-summary keep-together">
          <div><span>{label('paid')}</span><strong>₹{formatInr(invoice.paidPaise)}</strong></div>
          <div><span>{label('outstanding')}</span><strong>₹{formatInr(invoice.outstandingPaise)}</strong></div>
        </section>
      )}

      <DocSignature company={companyName} label={data.signatoryLabel} signature={signatureMode === 'digital' ? data.signature : null} />

      <DocBank bank={data.bank} />

      <DocContact note={data.contactNote} email={data.company?.email} />

      <footer className="doc-footer">
        {label('generated')} {formatDate(todayISO())}
      </footer>
    </>
  );
}
