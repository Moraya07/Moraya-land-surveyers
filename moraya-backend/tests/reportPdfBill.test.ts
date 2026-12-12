import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { renderReportPdf } from '../src/export/reportPdf';

import { billSampleReport } from './helpers/billSample';

const signature = new Uint8Array(
  readFileSync(resolve(__dirname, 'fixtures/bill-signature.jpeg')),
);

async function open(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes);
  const pages = document.getPages().map((page) => page.getSize());

  return { document, pages };
}

describe('report PDF follows the bill layout', () => {
  it('is an A4 portrait page for the bill\'s own 6 columns, one page', async () => {
    const { pages } = await open(
      await renderReportPdf(billSampleReport(6, signature)),
    );

    expect(pages).toHaveLength(1);
    expect(pages[0]!.width).toBeCloseTo(595.28, 0);
    expect(pages[0]!.height).toBeCloseTo(841.89, 0);
  });

  it('is A4 landscape above 6 columns, on every page', async () => {
    const { pages } = await open(
      await renderReportPdf(billSampleReport(9, signature, 40)),
    );

    expect(pages.length).toBeGreaterThan(2);

    for (const page of pages) {
      expect(page.width).toBeCloseTo(841.89, 0);
      expect(page.height).toBeCloseTo(595.28, 0);
    }
  });

  it('draws the saved signature (PNG / JPEG) and skips WebP or a broken picture', async () => {
    const withSignature = await renderReportPdf(billSampleReport(6, signature));
    const without = await renderReportPdf(billSampleReport(6, null));
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2, 3, 4,
    ]);

    expect(withSignature.length).toBeGreaterThan(without.length + 3000);

    for (const bytes of [webp, new Uint8Array([1, 2, 3])]) {
      const result = await renderReportPdf({
        ...billSampleReport(6),
        signatureImage: { contentType: 'image/webp', bytes },
      });

      expect(Math.abs(result.length - without.length)).toBeLessThan(200);
    }
  });

  it('prints Marathi data, summary, pending and notes without error', async () => {
    const base = billSampleReport(6, signature, 3);
    const { pages } = await open(
      await renderReportPdf({
        ...base,
        subject: { employeeName: 'आशा पाटील', employeeCode: 'EMP-001' },
        rows: base.rows.map((row) => ({
          ...row,
          description: 'साइटनुसार एकूण काम — रस्ता सर्वेक्षण',
        })),
        totals: { ...base.totals, expensePaise: 250075 },
        pending: { amountPaise: 1000, workEntries: 4 },
        notes: ['टीप: ही आकडेवारी अंतिम नाही.'],
      }),
    );

    expect(pages.length).toBeGreaterThanOrEqual(1);
  });

  it('handles an empty report without bank details, and a Total label in a numeric first column', async () => {
    const { bank: _bank, ...noBank } = billSampleReport(6, signature);

    void _bank;

    await expect(
      renderReportPdf({ ...noBank, rows: [], totals: {} }),
    ).resolves.toBeInstanceOf(Uint8Array);

    // Sr. No. is a number column: the "Total" label must not become NaN.
    const bytes = await renderReportPdf(billSampleReport(6, null, 2));

    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('NaN');
  });

  it('survives very long unbroken text and 2-column reports', async () => {
    const base = billSampleReport(6, signature, 3);
    const narrow = {
      ...base,
      columns: [base.columns[1]!, base.columns[5]!],
      rows: base.rows.map((row) => ({
        description: 'X'.repeat(400),
        amountPaise: row.amountPaise ?? 0,
      })),
      totals: { amountPaise: 9 },
    };

    await expect(renderReportPdf(narrow)).resolves.toBeInstanceOf(Uint8Array);
  });
});
