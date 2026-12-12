import type { Bank, Company, SignatureInfo } from '../../api/types';
import { useSignatureImage } from './useSignatureImage';

/**
 * Building blocks of the "BILL 1" sheet (INVOICE_MS_25.xlsx, see BILL_SPEC.md).
 * The invoice (InvoiceDocument) and every report (ReportDocument) are built from
 * these same parts, so the letterhead, signature, bank details and footer look
 * the same on all documents. The matching CSS is the `.bill-*` rules in print.css.
 * Labels are fixed English, exactly as on the sheet.
 */

export function hasValue(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function companyNameOf(company: Company | null | undefined): string {
  return (company?.name.trim() || 'MORAYA LAND SURVEYORS').toUpperCase();
}

/** Letterhead (rows 2-6 of the sheet): logo, name, services, address, mobile, PAN, thick rule. */
export function BillLetterhead({ company }: { company: Company | null | undefined }) {
  const mobiles = company?.mobiles.filter((mobile) => mobile.trim()) ?? [];
  const taxLine = [
    hasValue(company?.pan) ? `PAN No. : ${company?.pan}` : '',
    hasValue(company?.gstin) ? `GSTIN : ${company?.gstin}` : '',
  ].filter(Boolean).join('     ');

  return (
    <>
      <header className="bill-head">
        <img src="/moraya-logo.svg" alt="" className="bill-logo" draggable={false} />
        <div className="bill-company">{companyNameOf(company)}</div>
        {hasValue(company?.servicesLine) && <div className="bill-services">{company?.servicesLine}</div>}
        {hasValue(company?.address) && <div className="bill-address">{company?.address}</div>}
        {mobiles.length > 0 && <div className="bill-contact">Mobile :- {mobiles.join(' - ')}</div>}
        {taxLine && <div className="bill-contact">{taxLine}</div>}
      </header>
      <div className="bill-rule" />
    </>
  );
}

interface BillSignatureProps {
  /** Text above the image (the company name on the sheet). */
  label: string;
  signature?: SignatureInfo | null;
}

/** Signature block (H21 of the sheet): company name, signature image under it. */
export function BillSignature({ label, signature }: BillSignatureProps) {
  const signatureUrl = useSignatureImage(signature);

  return (
    <div className="bill-sign keep-together">
      <div className="bill-sign-box">
        <div className="bill-sign-label">{label.toUpperCase()}</div>
        <div className="bill-sign-image">
          {signatureUrl && <img src={signatureUrl} alt="Signature" draggable={false} />}
        </div>
      </div>
    </div>
  );
}

/** Bank details block (rows 26-31 of the sheet). */
export function BillBank({ bank }: { bank: Bank }) {
  return (
    <section className="bill-bank keep-together">
      <div>BANK DETAILS</div>
      {hasValue(bank.bankName) && <div className="bill-bank-name">BANK NAME :- {bank.bankName}</div>}
      {hasValue(bank.accountHolder) && <div>BANK HOLDER NAME:-{bank.accountHolder}</div>}
      {(hasValue(bank.accountNumber) || hasValue(bank.ifsc)) && (
        <div>
          {[
            hasValue(bank.accountNumber) ? `A/C NO. :- ${bank.accountNumber}` : '',
            hasValue(bank.ifsc) ? `IFSC CODE :- ${bank.ifsc}` : '',
          ].filter(Boolean).join(', ')}
        </div>
      )}
      {hasValue(bank.branch) && <div>BRANCH :- {bank.branch}</div>}
      {hasValue(bank.upiId) && <div>UPI ID :- {bank.upiId}</div>}
    </section>
  );
}

interface BillFooterProps {
  note?: string | null;
  email?: string | null;
}

/** Footer (rows 36-38 of the sheet): thick navy rule, bold note, bold italic centred e-mail. */
export function BillFooter({ note, email }: BillFooterProps) {
  return (
    <footer className="bill-foot keep-together">
      <div className="bill-foot-rule" />
      {hasValue(note) && <div className="bill-note">{note}</div>}
      {hasValue(email) && <div className="bill-email">Email Id-     {email}</div>}
    </footer>
  );
}
