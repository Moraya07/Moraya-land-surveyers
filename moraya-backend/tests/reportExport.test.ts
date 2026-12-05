import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';

import type { ReportResult } from '../src/reports/core';
import { renderReportPdf } from '../src/export/pdf';
import { renderReportXlsx } from '../src/export/xlsx';
import {
  formatCellText,
  formatDateText,
  reportTitle,
  visibleFilters,
} from '../src/export/reportFormat';

const result: ReportResult = {
  reportKey: 'employee-expense',
  title: 'Employee Expense Invoice',
  generatedAt: '2026-12-05T08:00:00.000Z',
  official: true,
  period: { from: '2026-11-01', to: '2026-11-30', label: 'November 2026' },
  filters: {
    period: 'this-month',
    from: '2026-11-01',
    to: '2026-11-30',
    label: 'November 2026',
    employeeId: 'x',
    client: 'ACME',
  },
  subject: { employeeName: 'Asha Patil', employeeCode: 'E-1' },
  columns: [
    { key: 'date', label: 'Date', align: 'left', type: 'date' },
    { key: 'category', label: 'Category', align: 'left', type: 'text' },
    { key: 'amountPaise', label: 'Amount', align: 'right', type: 'money' },
  ],
  rows: [
    { date: '2026-11-03', category: 'Fuel', amountPaise: 125050 },
    { date: '2026-11-04', category: 'Travel & stay <A>', amountPaise: 99900 },
  ],
  totals: { amountPaise: 224950 },
  pending: { amountPaise: 1000 },
  notes: ['Official totals include VERIFIED records only.'],
  company: {
    name: 'Moraya Land Surveyors',
    servicesLine: 'Survey',
    address: 'Pune',
    mobiles: ['9876543210'],
    pan: 'ABCDE1234F',
    email: 'a@b.in',
    gstin: null,
  },
};

describe('report export formatting', () => {
  it('uses the same titles and date format as the on-screen report', () => {
    expect(reportTitle(result)).toBe('Employee expense report');
    expect(formatDateText('2026-11-03')).toBe('03 Nov 2026');
  });

  it('formats money like the screen and hides internal filters', () => {
    expect(formatCellText(result.columns[2]!, 125050, 'Rs. ')).toBe('Rs. 1,250.50');
    expect(visibleFilters(result)).toEqual([['Client', 'ACME']]);
  });
});

describe('report PDF and Excel', () => {
  it('builds a PDF', async () => {
    const bytes = await renderReportPdf(result);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  });

  it('builds a workbook with the logo, merged letterhead and print titles', () => {
    const files = unzipSync(renderReportXlsx(result));
    expect(Object.keys(files)).toContain('xl/media/logo.png');
    expect(Object.keys(files)).toContain('xl/drawings/drawing1.xml');

    const sheet = new TextDecoder().decode(files['xl/worksheets/sheet1.xml']);
    expect(sheet).toContain('MORAYA LAND SURVEYORS');
    expect(sheet).toContain('Travel &amp; stay &lt;A&gt;');
    expect(sheet).toContain('<mergeCells');

    const book = new TextDecoder().decode(files['xl/workbook.xml']);
    expect(book).toContain('_xlnm.Print_Titles');
  });
});
