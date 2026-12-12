import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { I18nProvider } from '../../i18n';
import type { ReportResult } from '../../api/types';
import { ReportDocument } from './ReportDocument';

const company = {
  name: 'Moraya Land Surveyors',
  servicesLine: 'Survey by Electronic total station',
  address: 'Pune 411023',
  mobiles: ['7348908461'],
  pan: 'EJUPP2550P',
  email: 'sachinpingle89@gmail.com',
  gstin: null,
};

const bank = {
  accountHolder: 'MORAYA LAND SURVEYORS',
  bankName: 'SOME BANK',
  accountNumber: '000101607000001194',
  ifsc: 'RATN0000060',
  branch: 'ITKUR',
  upiId: null,
};

function report(overrides: Partial<ReportResult>): ReportResult {
  return {
    reportKey: 'overall-work-site-no-expense',
    title: 'Overall Work by Site',
    generatedAt: '2026-12-11T07:50:00.000Z',
    official: true,
    period: { from: '2026-09-01', to: '2026-09-30', label: '01-09-2026 to 30-09-2026' },
    filters: {},
    subject: null,
    columns: [
      { key: 'site', label: 'Site', align: 'left', type: 'text' },
      { key: 'incomePaise', label: 'Income', align: 'right', type: 'money' },
    ],
    rows: [{ site: 'ABC Site', incomePaise: 3500050 }],
    totals: { incomePaise: 3500050 },
    pending: null,
    notes: [],
    company,
    bank,
    signature: null,
    contactNote: 'Note:- call 7348908461',
    ...overrides,
  };
}

function render(result: ReportResult): string {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      null,
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(ReportDocument, { result, company }),
      ),
    ),
  );
}

describe('shared report template (like the bill sheet)', () => {
  const reports: Array<[string, ReportResult]> = [
    ['work report', report({})],
    [
      'salary report with summary and pending',
      report({
        reportKey: 'overall-salary',
        title: 'Overall Salary',
        columns: [
          { key: 'employee', label: 'Employee', align: 'left', type: 'text' },
          { key: 'salaryAmountPaise', label: 'Salary', align: 'right', type: 'money' },
        ],
        rows: [{ employee: 'Rahul', salaryAmountPaise: 4500000 }],
        totals: { salaryAmountPaise: 4500000, advancePaise: 500000 },
        pending: { salaryPendingPaise: 100000 },
      }),
    ],
    [
      'employee report with subject and filters',
      report({
        reportKey: 'employee-expense',
        subject: { employeeName: 'Rahul Patil', employeeCode: 'EMP-004', designation: 'Surveyor' },
        filters: { status: 'VERIFIED' },
      }),
    ],
  ];

  it.each(reports)('%s uses the sheet blocks in order', (_name, result) => {
    const html = render(result);
    const order = ['bill-head', 'bill-title', 'bill-info', 'bill-rtable', 'bill-sign', 'bill-bank', 'bill-foot'];
    let from = 0;

    for (const marker of order) {
      const at = html.indexOf(`"${marker}`, from) >= 0 ? html.indexOf(`"${marker}`, from) : html.indexOf(` ${marker}`, from);
      expect(at, `${marker} is present and after the previous block`).toBeGreaterThanOrEqual(from);
      from = at;
    }

    expect(html).toContain('BANK DETAILS');
    expect(html).toContain('A/C NO. :- 000101607000001194, IFSC CODE :- RATN0000060');
    expect(html).toContain('Email Id-');
    expect(html).toContain('Note:- call 7348908461');
  });

  it('shows money as on the sheet: plain digits, no rupee sign', () => {
    const html = render(report({}));

    expect(html).toContain('35000.50');
    expect(html).not.toContain('₹');
  });

  it('prints the total row, the summary box and the pending box', () => {
    const html = render(reports[1]![1]);

    expect(html).toContain('bill-rtotal');
    expect(html).toContain('bill-box-pending');
    expect(html).toContain('Advance');
  });

  it('lists subject and filters in the details block', () => {
    const html = render(reports[2]![1]);

    expect(html).toContain('Rahul Patil');
    expect(html).toContain('EMP-004');
    expect(html).toContain('VERIFIED');
  });

  it('shows an empty-state row and no total row when there are no records', () => {
    const html = render(report({ rows: [], totals: {} }));

    expect(html).toContain('bill-empty');
    expect(html).not.toContain('bill-rtotal');
  });

  it('leaves the bank block out when the API sent no bank', () => {
    expect(render(report({ bank: undefined }))).not.toContain('BANK DETAILS');
  });
});
