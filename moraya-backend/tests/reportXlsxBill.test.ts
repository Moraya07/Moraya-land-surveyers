import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';

import { renderReportXlsx } from '../src/export/xlsx';
import { imageSize } from '../src/export/imageSize';
import {
  bankSheetLines,
  billStamp,
  wrapWords,
} from '../src/export/reportFormat';

import { billSampleReport } from './helpers/billSample';

const signature = new Uint8Array(
  readFileSync(resolve(__dirname, 'fixtures/bill-signature.jpeg')),
);

const text = (bytes: Uint8Array | undefined): string =>
  new TextDecoder().decode(bytes);

function open(bytes: Uint8Array) {
  const files = unzipSync(bytes);

  return {
    files,
    sheet: text(files['xl/worksheets/sheet1.xml']),
    styles: text(files['xl/styles.xml']),
    book: text(files['xl/workbook.xml']),
    drawing: text(files['xl/drawings/drawing1.xml']),
  };
}

/** `ht` of a row, or null. */
function rowHeight(sheet: string, row: number): number | null {
  const match = new RegExp(`<row r="${row}"[^>]* ht="([\\d.]+)"`).exec(sheet);

  return match ? Number(match[1]) : null;
}

describe('Excel export follows the bill sheet (BILL_SPEC.md)', () => {
  const nine = open(renderReportXlsx(billSampleReport(9, signature)));

  it('merges the letterhead, title and details like the sheet (B:J)', () => {
    for (const ref of ['B2:J2', 'B4:J4', 'B5:J5', 'B6:J6', 'B11:J11', 'H12:J12']) {
      expect(nine.sheet).toContain(`<mergeCell ref="${ref}"/>`);
    }

    // B3 (services line) is not merged on the sheet.
    expect(nine.sheet).not.toContain('<mergeCell ref="B3:J3"/>');
  });

  it('uses the sheet row heights for the letterhead and title', () => {
    expect(rowHeight(nine.sheet, 2)).toBe(39);
    expect(rowHeight(nine.sheet, 3)).toBe(15.75);
    expect(rowHeight(nine.sheet, 4)).toBe(31.5);
    expect(rowHeight(nine.sheet, 6)).toBe(17.25);
    expect(rowHeight(nine.sheet, 10)).toBe(15.75);
    expect(rowHeight(nine.sheet, 11)).toBe(19.5);
  });

  it("uses the sheet's fonts and colours", () => {
    expect(nine.styles).toContain('<name val="Times New Roman"/>');
    expect(nine.styles).toContain('<name val="Calibri"/>');
    expect(nine.styles).toContain('<sz val="22"/>');
    expect(nine.styles).toContain('FFFF0066'); // company name
    expect(nine.styles).toContain('FF3366FF'); // address lines
    expect(nine.styles).toContain('FF002060'); // footer note
    expect(nine.styles).toContain('style="thick"');
    expect(nine.styles).toContain('style="medium"');
    expect(nine.styles).not.toContain('Arial');
  });

  it('keeps the sheet defaults and page setup (A4, margins, default widths)', () => {
    expect(nine.sheet).toContain('defaultColWidth="9" defaultRowHeight="15"');
    expect(nine.sheet).toContain(
      '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>',
    );
    expect(nine.sheet).toContain('paperSize="9"');
    expect(nine.sheet).toContain('fitToWidth="1" fitToHeight="0"');
    // 9 columns: landscape; the bill's 6 columns: portrait.
    expect(nine.sheet).toContain('orientation="landscape"');
    expect(open(renderReportXlsx(billSampleReport(6))).sheet).toContain(
      'orientation="portrait"',
    );
  });

  it('writes the letterhead, bank block and footer text of the sheet', () => {
    expect(nine.sheet).toContain('     MORAYA LAND SURVEYORS ');
    expect(nine.sheet).toContain('Mobile :- 7348908461 - 6360451012');
    expect(nine.sheet).toContain('PAN No. : EJUPP2550P');
    expect(nine.sheet).toContain('BANK DETAILS');
    expect(nine.sheet).toContain('BANK HOLDER NAME:-MORAYA LAND SURVEYORS');
    expect(nine.sheet).toContain(
      'A/C NO. :- 000101607000001194, IFSC CODE :- RATN0000060',
    );
    expect(nine.sheet).toContain('BRANCH :- ITKUR');
    expect(nine.sheet).toContain('Note:- If you have any question');
    expect(nine.sheet).toContain('Email Id-     sachinpingle89@gmail.com');
    expect(nine.sheet).toContain('Date-20-09-2026');
  });

  it('sets the print area (B to last column) and repeats the table header', () => {
    expect(nine.book).toMatch(/_xlnm\.Print_Area[^>]*>[^<]*\$B\$1:\$J\$\d+/);
    expect(nine.book).toMatch(/_xlnm\.Print_Titles[^>]*>[^<]*!\$1[0-9]:\$1[0-9]/);
  });

  it('embeds the logo and the saved signature picture', () => {
    expect(Object.keys(nine.files)).toEqual(
      expect.arrayContaining([
        'xl/media/logo.png',
        'xl/media/signature.jpeg',
        'xl/drawings/drawing1.xml',
      ]),
    );
    expect(text(nine.files['[Content_Types].xml'])).toContain(
      'Extension="jpeg"',
    );
    expect((nine.drawing.match(/<xdr:pic>/g) ?? []).length).toBe(2);

    // Fits inside the sheet's 190 x 61 px picture box.
    const sizes = [
      ...nine.drawing.matchAll(/<a:xfrm>.*?<a:ext cx="(\d+)" cy="(\d+)"/g),
    ].map((m) => [Number(m[1]) / 9525, Number(m[2]) / 9525] as const);
    const [signatureWidth, signatureHeight] = sizes[1]!;

    expect(signatureWidth).toBeLessThanOrEqual(190.5);
    expect(signatureHeight).toBeLessThanOrEqual(61.5);
  });

  it('leaves the signature out (no crash) for WebP or a broken image', () => {
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2, 3, 4,
      5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
    ]);
    const base = billSampleReport(6);

    for (const bytes of [webp, new Uint8Array([1, 2, 3])]) {
      const result = open(
        renderReportXlsx({
          ...base,
          signatureImage: { contentType: 'image/webp', bytes },
        }),
      );

      expect((result.drawing.match(/<xdr:pic>/g) ?? []).length).toBe(1);
      expect(Object.keys(result.files)).not.toContain('xl/media/signature.png');
    }
  });

  it('leaves out the bank block when the API sends no bank details', () => {
    const { bank: _bank, ...withoutBank } = billSampleReport(6, signature);
    void _bank;

    const result = open(renderReportXlsx(withoutBank));

    expect(result.sheet).not.toContain('BANK DETAILS');
    expect(result.sheet).toContain('MORAYA LAND SURVEYORS');
  });
});

describe('Excel export totals, numbers and dates', () => {
  it('writes the Total row as =SUM() with the cached result', () => {
    const { sheet } = open(renderReportXlsx(billSampleReport(6, null, 3)));

    // Qty D, Rate F, Amount G; rows 16-18 (3 rows) -> total row 19.
    const formulas = [...sheet.matchAll(/<c r="([A-Z]+\d+)"[^>]*><f>(SUM\([^<]+)<\/f><v>([^<]+)<\/v>/g)].map(
      (m) => [m[1], m[2], Number(m[3])] as const,
    );

    expect(formulas.length).toBe(3);

    const amount = formulas.find(([cell]) => cell?.startsWith('G'));

    // 7+8+9 = 24 visits x 5000 = 120000
    expect(amount?.[1]).toMatch(/^SUM\(G\d+:G\d+\)$/);
    expect(amount?.[2]).toBe(120000);
  });

  it('writes a total that is not the sum of its rows as the report\'s own number', () => {
    const base = billSampleReport(6, null, 2);
    const odd = {
      ...base,
      totals: { ...base.totals, amountPaise: 123400 },
    };
    const { sheet } = open(renderReportXlsx(odd));

    expect(sheet).not.toMatch(/<f>SUM\(G\d+:G\d+\)<\/f>/);
    expect(sheet).toContain('<v>1234</v>');
  });

  it('shows money like the sheet (General) and uses 0.00 only with paise', () => {
    const { sheet, styles } = open(
      renderReportXlsx(billSampleReport(9, null, 2)),
    );

    // 12500.50 is a fractional rupee amount.
    expect(sheet).toContain('<v>12500.5</v>');
    expect(sheet).toContain('<v>35000</v>');
    expect(styles).toContain('numFmtId="2"'); // 0.00
    expect(styles).not.toContain('₹');
  });

  it('writes real dates shown dd-mm-yyyy', () => {
    const base = billSampleReport(6);
    const withDate = {
      ...base,
      columns: [
        { key: 'date', label: 'Date', align: 'left' as const, type: 'date' as const },
        ...base.columns.slice(0, 1),
      ],
      rows: [{ date: '2026-11-03', srNo: 1 }],
      totals: {},
    };
    const { sheet, styles } = open(renderReportXlsx(withDate));

    // 2026-11-03 = serial 46329
    expect(sheet).toContain('<v>46329</v>');
    expect(styles).toContain('formatCode="dd\\-mm\\-yyyy"');
  });

  it('shows an empty report with a message, no total row and no crash', () => {
    const { sheet } = open(
      renderReportXlsx({ ...billSampleReport(6), rows: [], totals: {} }),
    );

    expect(sheet).toContain('No records for this period.');
    expect(sheet).not.toContain('<f>');
  });

  it('boxes the Summary and the dashed Pending block with the right values', () => {
    const base = billSampleReport(6);
    const { sheet, styles } = open(
      renderReportXlsx({
        ...base,
        totals: { ...base.totals, expensePaise: 250075 },
        pending: { amountPaise: 1000, workEntries: 4 },
      }),
    );

    expect(sheet).toContain('>Summary<');
    expect(sheet).toContain('Pending (not included in totals)');
    expect(sheet).toContain('<v>2500.75</v>');
    expect(styles).toContain('style="dashed"');
  });

  it('keeps ids, quotes and angle brackets safe in the xml', () => {
    const base = billSampleReport(6);
    const { sheet } = open(
      renderReportXlsx({
        ...base,
        rows: [{ ...base.rows[0]!, description: 'Fuel & <stay> "A"' }],
        notes: ['Note with <b> & more'],
      }),
    );

    expect(sheet).toContain('Fuel &amp; &lt;stay&gt; &quot;A&quot;');
    expect(sheet).toContain('- Note with &lt;b&gt; &amp; more');
  });

  it('keeps the block at least as wide as the bill (B:J) even for 3 columns', () => {
    const base = billSampleReport(6);
    const narrow = {
      ...base,
      columns: [base.columns[1]!, base.columns[2]!, base.columns[5]!],
      totals: { amountPaise: base.totals.amountPaise ?? 0 },
    };
    const { sheet } = open(renderReportXlsx(narrow));
    const widths = [...sheet.matchAll(/<col [^>]*width="([\d.]+)"/g)].map((m) =>
      Number(m[1]),
    );

    // The block is at least 4 columns wide; the table's last column runs
    // over the spare one (merged) so the frame reaches the right edge.
    expect(widths.length).toBe(4);
    expect(widths.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(81.4);
    expect(sheet).toMatch(/<mergeCell ref="D\d+:E\d+"\/>/);
  });
});

describe('export helpers', () => {
  it('billStamp gives the sheet date (dd-mm-yyyy) and time in Indian time', () => {
    expect(billStamp('2026-09-20T09:30:00.000Z')).toEqual({
      date: '20-09-2026',
      time: '3:00 pm',
    });
    // 22:00 UTC is already the next day in India.
    expect(billStamp('2026-12-31T22:00:00.000Z').date).toBe('01-01-2027');
    expect(billStamp('nonsense')).toEqual({ date: '', time: '' });
  });

  it('bankSheetLines writes the five lines of the sheet and a UPI line only when saved', () => {
    const bank = {
      accountHolder: 'MORAYA LAND SURVEYORS',
      bankName:
        'SHIKSHAN MAHARSHI DNYANDEV MOHEKAR MULTISTATE CO-OPERATIVE CREDIT SOCIETY LTD. MOHA',
      accountNumber: '000101607000001194',
      ifsc: 'RATN0000060',
      branch: 'ITKUR',
      upiId: null,
    };

    // Narrow: the long bank name continues on a second indented line.
    const narrow = bankSheetLines(bank, 58);

    expect(narrow.map((line) => line.text)).toEqual([
      'BANK DETAILS',
      'BANK NAME :- SHIKSHAN MAHARSHI DNYANDEV MOHEKAR MULTISTATE',
      'CO-OPERATIVE CREDIT SOCIETY LTD. MOHA',
      'BANK HOLDER NAME:-MORAYA LAND SURVEYORS',
      'A/C NO. :- 000101607000001194, IFSC CODE :- RATN0000060',
      'BRANCH :- ITKUR',
    ]);
    expect(narrow.map((line) => line.continuation)).toEqual([
      false, false, true, false, false, false,
    ]);

    expect(bankSheetLines(bank, 200)).toHaveLength(5);
    expect(
      bankSheetLines({ ...bank, upiId: 'a@upi' }, 200).at(-1)?.text,
    ).toBe('UPI ID :- a@upi');
    expect(
      bankSheetLines({ ...bank, bankName: '', branch: '' }, 200).map((l) => l.text),
    ).toEqual([
      'BANK DETAILS',
      'BANK HOLDER NAME:-MORAYA LAND SURVEYORS',
      'A/C NO. :- 000101607000001194, IFSC CODE :- RATN0000060',
    ]);
    expect(bankSheetLines(null, 60)).toEqual([]);
  });

  it('wrapWords keeps long words whole', () => {
    expect(wrapWords('aa bb cc', 5)).toEqual(['aa bb', 'cc']);
    expect(wrapWords('abcdefghij kl', 4)).toEqual(['abcdefghij', 'kl']);
    expect(wrapWords('   ', 10)).toEqual([]);
  });

  it('imageSize reads PNG and JPEG headers and rejects other files', () => {
    expect(imageSize(signature)).toMatchObject({ type: 'jpeg' });
    expect(imageSize(signature)!.width).toBeGreaterThan(100);

    const png = new Uint8Array(24);

    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 300);
    new DataView(png.buffer).setUint32(20, 100);

    expect(imageSize(png)).toEqual({ type: 'png', width: 300, height: 100 });
    expect(imageSize(new Uint8Array([1, 2, 3, 4, 5]))).toBeNull();
  });
});
