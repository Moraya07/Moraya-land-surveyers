import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';

import { renderInvoicePdf, type InvoicePrintData } from '../src/export/pdf';
import { formatBillAmount } from '../src/lib/money';

function sample(itemCount: number, overrides: Partial<InvoicePrintData> = {}): InvoicePrintData {
  const items = Array.from({ length: itemCount }, (_, index) => ({
    lineNo: index + 1,
    description: `ROAD SURVEY, CENTER LINE MARKING & LEVEL CHECKING. SECTION ${index + 1}`,
    quantity: 7,
    unit: 'VISIT',
    ratePaise: 500_000,
    amountPaise: 3_500_000,
  }));

  return {
    company: {
      name: 'Moraya Land Surveyors',
      servicesLine: 'Survey by Electronic total station and G.P.S. Road, water supply and Irrigation',
      address: 'SR. NO. 85/1/13B PARESH TOWER FL.NO 401 SHIVANE, KAMTHE WASTI PUNE, PUNE 411023.',
      mobiles: ['7348908461', '6360451012'],
      pan: 'EJUPP2550P',
      email: 'sachinpingle89@gmail.com',
      gstin: null,
    },
    bank: {
      accountHolder: 'MORAYA LAND SURVEYORS',
      bankName: 'SHIKSHAN MAHARSHI DNYANDEV MOHEKAR MULTISTATE CO-OPERATIVE CREDIT SOCIETY LTD. MOHA',
      accountNumber: '000101607000001194',
      ifsc: 'RATN0000060',
      branch: 'ITKUR',
      upiId: null,
    },
    invoiceNoDisplay: '2026/27/MS 25',
    invoiceDate: '2026-09-20',
    clientName: 'BAJARE ASSOCIATES',
    siteLine: 'PANDHVDAND ROAD N0 -16',
    items,
    totalPaise: items.reduce((total, item) => total + item.amountPaise, 0),
    amountInWords: 'Thirty Five Thousand Rupees Only.',
    visitDates: ['2026-09-07', '2026-09-10', '2026-09-11'],
    contactNote: 'Note:- If you have any question concerning this quotation contact -7348908461',
    signatoryLabel: '',
    signatureImage: null,
    status: 'ISSUED',
    ...overrides,
  };
}

describe('bill amounts (Excel "General")', () => {
  it.each([
    [3_500_000, '35000'],
    [500_000, '5000'],
    [3_500_050, '35000.50'],
    [99, '0.99'],
    [0, '0'],
    [-250_000, '-2500'],
  ])('formatBillAmount(%i) = %s', (paise, expected) => {
    expect(formatBillAmount(paise)).toBe(expected);
  });
});

describe('invoice PDF in the layout of the bill sheet', () => {
  it('makes a one-page PDF for one item', async () => {
    const bytes = await renderInvoicePdf(sample(1));
    const document = await PDFDocument.load(bytes);

    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(document.getPageCount()).toBe(1);
  });

  it('continues on more pages for a long table and keeps working with no signature', async () => {
    const document = await PDFDocument.load(await renderInvoicePdf(sample(14)));

    expect(document.getPageCount()).toBeGreaterThan(1);
  });

  it('works without bank details, note, email and visit dates', async () => {
    const data = sample(1, {
      bank: { accountHolder: '', bankName: '', accountNumber: '', ifsc: '', branch: '', upiId: null },
      contactNote: '',
      visitDates: [],
      company: { ...sample(1).company, email: '' },
    });

    const document = await PDFDocument.load(await renderInvoicePdf(data));

    expect(document.getPageCount()).toBe(1);
  });

  it('does not print the SITE DETAILS (visit dates) table', async () => {
    const manyDates = Array.from({ length: 45 }, (_, index) => `2026-09-${String((index % 28) + 1).padStart(2, '0')}`);
    const document = await PDFDocument.load(
      await renderInvoicePdf(sample(1, { visitDates: manyDates })),
    );

    // 45 visit dates used to push the PDF onto extra pages; now the invoice stays on one page.
    expect(document.getPageCount()).toBe(1);
  });

  it('survives text the standard fonts cannot draw and an unsupported signature type', async () => {
    const data = sample(1, {
      clientName: 'बाजारे असोसिएट्स',
      signatureImage: { contentType: 'image/webp', bytes: new Uint8Array([1, 2, 3]) },
    });

    const document = await PDFDocument.load(await renderInvoicePdf(data));

    expect(document.getPageCount()).toBe(1);
  });

  it('draws DRAFT and CANCELLED invoices', async () => {
    for (const status of ['DRAFT', 'CANCELLED']) {
      const document = await PDFDocument.load(await renderInvoicePdf(sample(1, { status })));

      expect(document.getPageCount()).toBe(1);
    }
  });
});
