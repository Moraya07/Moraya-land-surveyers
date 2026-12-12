import type { InvoicePrint } from '../../api/types';
import { useT } from '../../i18n';
import { formatBillAmount, formatBillDate } from '../../lib/format';
import { BillBank, BillFooter, BillLetterhead, BillSignature, companyNameOf } from './BillParts';

interface InvoiceDocumentProps {
  data: InvoicePrint;
}

/**
 * The invoice, drawn like the "BILL 1" sheet of INVOICE_MS_25.xlsx (see BILL_SPEC.md):
 * letterhead, INVOICE box, To / Site / Bill no / Date, items table, total,
 * amount in words, signature, bank details and footer note.
 * The SITE DETAILS (visit dates) table is not printed.
 * Letterhead, signature, bank details and footer come from BillParts (shared with the reports).
 * Fixed English labels, exactly as on the sheet. The backend PDF (export/pdf.ts) draws the same layout.
 */
export function InvoiceDocument({ data }: InvoiceDocumentProps) {
  const { t } = useT();
  const { invoice, company, bank } = data;

  const signLabel = data.signatoryLabel.trim() || companyNameOf(company);
  const billNo = data.invoiceNoDisplay || invoice.invoiceNo || '—';

  return (
    <div className="bill">
      <BillLetterhead company={company} />

      <div className="bill-title">
        <span>INVOICE</span>
        {invoice.status === 'DRAFT' && <span className="bill-tag">{t('doc.invoice.draft')}</span>}
        {invoice.status === 'CANCELLED' && <span className="bill-tag">{t('doc.invoice.cancelled')}</span>}
      </div>

      <div className="bill-details keep-together">
        <div className="bill-d-label">To:</div>
        <div className="bill-d-value">{data.billTo || invoice.clientName || '—'}</div>
        <div className="bill-d-right">BILL NO: {billNo}</div>
        <div className="bill-d-label">Site:</div>
        <div className="bill-d-value">{data.siteLine || invoice.site.name || '—'}</div>
        <div className="bill-d-right bill-d-date">Date-{formatBillDate(invoice.invoiceDate)}</div>
      </div>

      <table className="bill-table">
        <colgroup>
          <col style={{ width: '9.7%' }} />
          <col style={{ width: '41.8%' }} />
          <col style={{ width: '8.7%' }} />
          <col style={{ width: '10.7%' }} />
          <col style={{ width: '13.6%' }} />
          <col style={{ width: '15.5%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Sr. No.</th>
            <th>Work Description</th>
            <th>Qty</th>
            <th>Unit</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={`${item.lineNo}-${index}`}>
              <td>{item.lineNo || index + 1}</td>
              <td className="bill-desc">{item.description}</td>
              <td>{item.quantity}</td>
              <td>{item.unit}</td>
              <td>{formatBillAmount(item.ratePaise)}</td>
              <td>{formatBillAmount(item.amountPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="bill-total keep-together">
        <div className="bill-total-label">Total Amount</div>
        <div className="bill-total-value">{formatBillAmount(invoice.totalPaise)}</div>
      </div>

      <div className="bill-words keep-together">
        Amount in words {(invoice.amountInWords || '').toUpperCase()}
      </div>

      <BillSignature label={signLabel} signature={data.signature} />
      <BillBank bank={bank} />
      <BillFooter note={data.contactNote} email={company.email} />
    </div>
  );
}
