import { describe, expect, it } from 'vitest';

import { companyLines, containsEmail, footerEmail, stripEmail } from '../src/export/reportFormat';

const EMAIL = 'sachinpingle89@gmail.com';

describe('company e-mail is shown once', () => {
  it('drops the footer e-mail when the contact note already has it', () => {
    const note = `Note:- If you have any question contact -7348908461 Email id- ${EMAIL}`;
    expect(containsEmail(note, EMAIL)).toBe(true);
    expect(footerEmail(note, EMAIL)).toBe('');
  });

  it('keeps the footer e-mail when the note does not have it', () => {
    expect(footerEmail('Call 7348908461', EMAIL)).toBe(EMAIL);
    expect(footerEmail('', '')).toBe('');
  });

  it('is case-insensitive', () => {
    expect(footerEmail('mail SachinPingle89@Gmail.com', EMAIL)).toBe('');
  });

  it('removes the e-mail and its label from a letterhead line', () => {
    expect(stripEmail(`PAN No. : ABCDE1234F Email Id- ${EMAIL}`, EMAIL)).toBe('PAN No. : ABCDE1234F');
    expect(stripEmail(`Email Id-     ${EMAIL}`, EMAIL)).toBe('');
    expect(stripEmail('Plain address line', EMAIL)).toBe('Plain address line');
  });

  it('keeps the e-mail out of the report letterhead lines', () => {
    const lines = companyLines({
      name: 'X', servicesLine: 'Land survey', address: `Pune ${EMAIL}`, mobiles: ['1'],
      pan: 'ABCDE1234F', email: EMAIL, gstin: null,
    });
    expect(lines.join('\n')).not.toContain(EMAIL);
    expect(lines).toContain('PAN No. : ABCDE1234F');
  });
});
