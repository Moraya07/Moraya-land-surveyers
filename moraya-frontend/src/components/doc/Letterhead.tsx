import type { Company } from '../../api/types';

interface LetterheadProps {
  company?: Company | null;
}

export function Letterhead({ company = null }: LetterheadProps) {
  const name = company?.name.trim() || 'MORAYA LAND SURVEYORS';
  const mobiles = company?.mobiles.filter((mobile) => mobile.trim()) ?? [];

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
              {company.servicesLine.trim() && (
                <div className="doc-company-line">{company.servicesLine}</div>
              )}
              {company.address.trim() && (
                <div className="doc-company-line">{company.address}</div>
              )}
              {mobiles.length > 0 && (
                <div className="doc-company-line">Mob: {mobiles.join(' / ')}</div>
              )}
              {company.pan.trim() && (
                <div className="doc-company-line">PAN: {company.pan}</div>
              )}
              {company.gstin?.trim() && (
                <div className="doc-company-line">GSTIN: {company.gstin}</div>
              )}
              {company.email.trim() && (
                <div className="doc-company-line">{company.email}</div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="doc-letterhead-rule" />
    </header>
  );
}
