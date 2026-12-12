import type { Company } from '../../api/types';

import { stripEmail } from './DocParts';

interface LetterheadProps {
  company?: Company | null;
}

export function Letterhead({ company = null }: LetterheadProps) {
  const name = company?.name.trim() || 'MORAYA LAND SURVEYORS';
  const mobiles = company?.mobiles.filter((mobile) => mobile.trim()) ?? [];
  // The e-mail belongs in the footer, so it is kept out of the letterhead lines.
  const clean = (text: string) => stripEmail(text, company?.email);

  return (
    <header className="doc-letterhead">
      <div className="doc-letterhead-brand">
        <img
          src="/moraya-logo.svg"
          alt="Moraya"
          className="doc-logo"
          draggable={false}
        />
        <div className="doc-letterhead-copy">
          <div className="doc-company-name">{name.toUpperCase()}</div>
          {company && (
            <>
              {clean(company.servicesLine) && (
                <div className="doc-company-line">{clean(company.servicesLine)}</div>
              )}
              {clean(company.address) && (
                <div className="doc-company-line">{clean(company.address)}</div>
              )}
              {mobiles.length > 0 && (
                <div className="doc-company-line">Mobile :- {mobiles.join(' - ')}</div>
              )}
              {clean(company.pan) && (
                <div className="doc-company-line">PAN No. : {clean(company.pan)}</div>
              )}
              {clean(company.gstin ?? '') && (
                <div className="doc-company-line">GSTIN : {clean(company.gstin ?? '')}</div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="doc-letterhead-rule" />
    </header>
  );
}
