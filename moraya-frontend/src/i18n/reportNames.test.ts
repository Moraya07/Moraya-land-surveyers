import { describe, expect, it } from 'vitest';

import enDoc from './en/doc';
import mrDoc from './mr/doc';
import enReports from './en/reports';
import mrReports from './mr/reports';

type Dict = Record<string, string>;

describe('the two Overall Work by Site reports', () => {
  it('have the exact English names', () => {
    const en = enDoc as Dict;

    expect(en['doc.report.overall-work-site']).toBe('Overall Work by Site: Income + Expense');
    expect(en['doc.report.overall-work-site-no-expense']).toBe('Overall Work by Site');
  });

  it('have different names in Marathi too', () => {
    const mr = mrDoc as Dict;

    expect(mr['doc.report.overall-work-site']).toBeTruthy();
    expect(mr['doc.report.overall-work-site-no-expense']).toBeTruthy();
    expect(mr['doc.report.overall-work-site']).not.toBe(mr['doc.report.overall-work-site-no-expense']);
  });

  it('have a list description and an Income column label in English and Marathi', () => {
    for (const [doc, reports] of [[enDoc, enReports], [mrDoc, mrReports]] as Array<[Dict, Dict]>) {
      expect(reports['reports.desc.overall-work-site']).toBeTruthy();
      expect(reports['reports.desc.overall-work-site-no-expense']).toBeTruthy();
      expect(doc['doc.col.incomePaise']).toBeTruthy();
      expect(doc['doc.sum.incomePaise']).toBeTruthy();
    }
  });
});
