import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';

import { onError } from '../src/middleware/errorHandler';
import { exportRoutes } from '../src/export/routes';
import { invoiceToReport, renderInvoiceXlsx } from '../src/export/invoiceXlsx';
import type { InvoicePrintData } from '../src/export/pdf';
import type { AppEnv, AuthContext, Permission } from '../src/types/env';

import { createFakeDb } from './helpers/fakeDb';

const text = (bytes: Uint8Array | undefined): string =>
  new TextDecoder().decode(bytes);

function sample(
  itemCount: number,
  overrides: Partial<InvoicePrintData> = {},
): InvoicePrintData {
  const items = Array.from({ length: itemCount }, (_, index) => ({
    lineNo: index + 1,
    description: `ROAD SURVEY & LEVEL CHECKING, SECTION ${index + 1}`,
    quantity: 7,
    unit: 'VISIT',
    ratePaise: 500_000,
    amountPaise: 3_500_000,
  }));

  return {
    company: {
      name: 'Moraya Land Surveyors',
      servicesLine: 'Survey by Electronic total station and G.P.S.',
      address: 'SR. NO. 85/1/13B PARESH TOWER, PUNE 411023.',
      mobiles: ['7348908461', '6360451012'],
      pan: 'EJUPP2550P',
      email: 'sachinpingle89@gmail.com',
      gstin: null,
    },
    bank: {
      accountHolder: 'MORAYA LAND SURVEYORS',
      bankName: 'SHIKSHAN MAHARSHI DNYANDEV MOHEKAR CREDIT SOCIETY',
      accountNumber: '000101607000001194',
      ifsc: 'RATN0000060',
      branch: 'ITKUR',
      upiId: null,
    },
    invoiceNoDisplay: '2026/27/MS 25',
    invoiceDate: '2026-09-20',
    clientName: 'BAJARE ASSOCIATES',
    siteLine: 'PANDHVDAND ROAD N0 -16, Pune',
    items,
    totalPaise: items.reduce((total, item) => total + item.amountPaise, 0),
    amountInWords: 'Thirty Five Thousand Rupees Only.',
    visitDates: ['2026-09-07', '2026-09-10'],
    contactNote: 'Note:- If you have any question contact -7348908461',
    signatoryLabel: '',
    signatureImage: null,
    status: 'ISSUED',
    ...overrides,
  };
}

function open(bytes: Uint8Array) {
  const files = unzipSync(bytes);

  return { files, sheet: text(files['xl/worksheets/sheet1.xml']) };
}

/** Number of table rows that carry a numeric Sr. No. in column A. */
function lineRowCount(sheet: string): number {
  return [...sheet.matchAll(/<c r="A\d+" s="\d+"><v>\d+<\/v><\/c>/g)].length;
}

describe('invoiceToReport (same numbers as the PDF)', () => {
  it('copies every figure from the invoice, in paise', () => {
    const data = sample(3);
    const report = invoiceToReport(data);

    expect(report.rows).toHaveLength(3);
    expect(report.rows[1]).toEqual({
      srNo: 2,
      description: 'ROAD SURVEY & LEVEL CHECKING, SECTION 2',
      qty: 7,
      unit: 'VISIT',
      ratePaise: 500_000,
      amountPaise: 3_500_000,
    });
    expect(report.totals).toEqual({ amountPaise: data.totalPaise });
    expect(report.subject).toMatchObject({ clientName: 'BAJARE ASSOCIATES' });
    expect(report.period.label).toContain('2026/27/MS 25');
    expect(report.notes).toEqual([
      'Amount in words: Thirty Five Thousand Rupees Only.',
      'Visit dates: 07 Sep 2026, 10 Sep 2026',
    ]);
  });

  it('uses the stored total even when it differs from the sum of the lines', () => {
    const report = invoiceToReport(sample(2, { totalPaise: 123_400 }));

    expect(report.totals.amountPaise).toBe(123_400);
  });

  it('marks draft and cancelled invoices as not official', () => {
    expect(invoiceToReport(sample(1)).official).toBe(true);
    expect(invoiceToReport(sample(1, { status: 'DRAFT' })).official).toBe(false);
    expect(invoiceToReport(sample(1, { status: 'DRAFT' })).title).toBe('INVOICE - DRAFT');
    expect(invoiceToReport(sample(1, { status: 'CANCELLED' })).official).toBe(false);
  });

  it('leaves out empty amount in words and visit dates', () => {
    const report = invoiceToReport(sample(1, { amountInWords: '  ', visitDates: [] }));

    expect(report.notes).toEqual([]);
  });
});

describe('renderInvoiceXlsx', () => {
  it('opens as a workbook and matches the invoice (lines, total, text)', () => {
    const data = sample(4);
    const { files, sheet } = open(renderInvoiceXlsx(data));

    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        'xl/workbook.xml',
        'xl/styles.xml',
        'xl/worksheets/sheet1.xml',
      ]),
    );

    // Line count matches.
    expect(lineRowCount(sheet)).toBe(4);
    expect([...sheet.matchAll(/SECTION \d/g)]).toHaveLength(4);

    // Money is numeric: 5000 rate, 35000 line amount, 140000 total.
    expect(sheet).toContain('<v>5000</v>');
    expect(sheet).toContain('<v>35000</v>');
    expect(sheet).toContain('<v>140000</v>');
    expect(sheet).not.toMatch(/inlineStr"><is><t[^>]*>[^<]*35,000/);

    // Letterhead, bill-to, words, bank, note.
    expect(sheet).toContain('MORAYA LAND SURVEYORS');
    expect(sheet).toContain('BAJARE ASSOCIATES');
    expect(sheet).toContain('PANDHVDAND ROAD N0 -16, Pune');
    expect(sheet).toContain('2026/27/MS 25');
    expect(sheet).toContain('Amount in words: Thirty Five Thousand Rupees Only.');
    expect(sheet).toContain('000101607000001194');
    expect(sheet).toContain('RATN0000060');
    expect(sheet).toContain('Note:- If you have any question');
  });

  it('keeps ampersands in descriptions safe in the xml', () => {
    const { sheet } = open(renderInvoiceXlsx(sample(1)));

    expect(sheet).toContain('ROAD SURVEY &amp; LEVEL CHECKING');
  });

  it('embeds the signature picture when one is given', () => {
    const png = new Uint8Array(24);

    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 300);
    new DataView(png.buffer).setUint32(20, 100);

    const { files } = open(
      renderInvoiceXlsx(
        sample(1, { signatureImage: { contentType: 'image/png', bytes: png } }),
      ),
    );

    expect(Object.keys(files)).toContain('xl/media/signature.png');
  });
});

/* ---------- route ---------- */

function makeAuth(
  role: AuthContext['role'],
  permissions: Permission[] = [],
): AuthContext {
  return {
    userId: 'user-1',
    employeeId: 'employee-1',
    employeeCode: 'EMP-001',
    name: 'Test',
    email: 'test@example.com',
    role,
    status: 'ACTIVE',
    permissions,
    salaryVisible: true,
  };
}

const ID = '0b2f6c7e-3a43-4b51-9a5a-1c3e0a9d8f10';

function invoiceRow(invoiceNo: string | null) {
  return {
    id: ID,
    invoice_no: invoiceNo,
    client_name: 'BAJARE ASSOCIATES',
    invoice_date: '2026-09-20',
    status: invoiceNo ? 'ISSUED' : 'DRAFT',
    total_paise: 7_000_000,
    amount_in_words: 'Seventy Thousand Rupees Only.',
    site: { id: 's1', name: 'PANDHVDAND ROAD', location: 'Pune' },
    items: [
      { line_no: 2, description: 'SECOND', quantity: 7, unit: 'VISIT', rate_paise: 500_000, amount_paise: 3_500_000 },
      { line_no: 1, description: 'FIRST', quantity: 7, unit: 'VISIT', rate_paise: 500_000, amount_paise: 3_500_000 },
    ],
    visit_dates: [{ visit_date: '2026-09-10' }, { visit_date: '2026-09-07' }],
  };
}

function makeApp(auth: AuthContext, invoiceNo: string | null = '2026/27/MS 25') {
  const { db } = createFakeDb((call) => {
    if (call.table === 'invoices') {
      return { data: invoiceRow(invoiceNo) };
    }

    return { data: [] };
  });

  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('auth', auth);
    c.set('db', db);
    await next();
  });
  app.route('/api', exportRoutes);
  app.onError(onError);

  return app;
}

const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('GET /api/invoices/:id/export?format=xlsx', () => {
  it('returns an Excel file named INVOICE-<invoice no>.xlsx', async () => {
    const app = makeApp(makeAuth('MAIN_ADMIN'));
    const response = await app.request(
      `/api/invoices/${ID}/export?format=xlsx&signature=manual`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(XLSX_TYPE);
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="INVOICE-2026-27-MS-25.xlsx"',
    );

    const { sheet } = open(new Uint8Array(await response.arrayBuffer()));

    // Lines come out in line_no order, total equals the invoice total.
    expect(sheet.indexOf('FIRST')).toBeGreaterThan(-1);
    expect(sheet.indexOf('FIRST')).toBeLessThan(sheet.indexOf('SECOND'));
    expect(lineRowCount(sheet)).toBe(2);
    expect(sheet).toContain('<v>70000</v>');
    expect(sheet).toContain('Visit dates: 07 Sep 2026, 10 Sep 2026');
  });

  it('names a draft invoice INVOICE-draft-<id>.xlsx', async () => {
    const app = makeApp(makeAuth('MAIN_ADMIN'), null);
    const response = await app.request(
      `/api/invoices/${ID}/export?format=xlsx&signature=manual`,
    );

    expect(response.headers.get('Content-Disposition')).toBe(
      `attachment; filename="INVOICE-draft-${ID}.xlsx"`,
    );
  });

  it('still returns the PDF for format=pdf', async () => {
    const app = makeApp(makeAuth('MAIN_ADMIN'));
    const response = await app.request(
      `/api/invoices/${ID}/export?format=pdf&signature=manual`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
  });

  it('rejects an unknown format', async () => {
    const app = makeApp(makeAuth('MAIN_ADMIN'));
    const response = await app.request(`/api/invoices/${ID}/export?format=docx`);

    expect(response.status).toBe(422);
  });

  it('needs the same permission as the PDF (billing_management)', async () => {
    const without = makeApp(makeAuth('SUB_ADMIN', ['report_view']));
    const withPermission = makeApp(makeAuth('SUB_ADMIN', ['billing_management']));
    const worker = makeApp(makeAuth('WORKER'));
    const url = `/api/invoices/${ID}/export?format=xlsx&signature=manual`;

    expect((await without.request(url)).status).toBe(403);
    expect((await worker.request(url)).status).toBe(403);
    expect((await withPermission.request(url)).status).toBe(200);
  });
});

