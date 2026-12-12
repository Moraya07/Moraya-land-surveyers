import type { Bank, SignatureInfo } from '../../api/types';
import { useT } from '../../i18n';
import { useSignatureImage } from './useSignatureImage';

export function hasValue(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** The company e-mail is shown once: in the footer, or in the contact note if the note has it. */
export function containsEmail(text: string | null | undefined, email: string | null | undefined): boolean {
  const e = (email ?? '').trim().toLowerCase();
  return e.length > 0 && (text ?? '').toLowerCase().includes(e);
}

/** Removes the e-mail (and an "Email Id-" label before it) from a letterhead line. */
export function stripEmail(text: string, email: string | null | undefined): string {
  const e = (email ?? '').trim();
  if (!e) return text;
  const escaped = e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:e-?mail(?:\\s*id)?\\s*[-:\u2013]*\\s*)?${escaped}`, 'gi');
  return text.replace(pattern, '').replace(/\s{2,}/g, ' ').trim();
}

interface DocSignatureProps {
  /** Company name above the signature (H21 of the reference sheet). */
  company: string;
  /** Text under the line. */
  label?: string;
  signature?: SignatureInfo | null;
}

/** Company name, the saved signature image on the line, optional signatory text under it. */
export function DocSignature({ company, label, signature }: DocSignatureProps) {
  const signatureUrl = useSignatureImage(signature);

  return (
    <div className="doc-signature keep-together">
      <div className="doc-signature-company">{company.toUpperCase()}</div>
      <div className="doc-signature-line">
        {signatureUrl && <img src={signatureUrl} alt="Signature" draggable={false} />}
      </div>
      <div>{hasValue(label) && label.trim().toUpperCase() !== company.toUpperCase() ? label : ' '}</div>
    </div>
  );
}

/** Bank details box: bank name, holder, A/C no., IFSC, branch (and UPI when saved). */
export function DocBank({ bank }: { bank?: Bank | null }) {
  const { t } = useT();

  if (!bank) return null;

  const label = (key: string) => t(`doc.invoice.${key}`);
  const rows = (
    [
      [label('bankName'), bank.bankName],
      [label('accountHolder'), bank.accountHolder],
      [label('accountNo'), bank.accountNumber],
      [label('ifsc'), bank.ifsc],
      [label('branch'), bank.branch],
      [label('upi'), bank.upiId ?? ''],
    ] as Array<[string, string]>
  ).filter((entry) => hasValue(entry[1]));

  if (rows.length === 0) return null;

  return (
    <section className="doc-bank-box keep-together">
      <h2>{label('bank')}</h2>
      <div className="doc-bank-grid">
        {rows.map(([rowLabel, value]) => (
          <div key={rowLabel}>
            <span className="doc-field-label">{rowLabel}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Note (phone) and e-mail line from the reference sheet's footer. */
export function DocContact({ note, email }: { note?: string | null; email?: string | null }) {
  return (
    <>
      {hasValue(note) && <p className="doc-contact-note">{note}</p>}
      {hasValue(email) && !containsEmail(note, email) && (
        <div className="doc-footer-email">Email Id-     {email}</div>
      )}
    </>
  );
}
