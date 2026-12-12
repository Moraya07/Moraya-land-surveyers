/**
 * Writes sample report PDFs built from the bill's own data:
 *   npx vite-node scripts/makeBillSamplePdf.ts <out-dir>
 * Files: pdf-6col.pdf (the bill's own columns), pdf-9col.pdf, pdf-long.pdf
 * (40 rows, several pages), pdf-marathi.pdf (Marathi text, summary, pending,
 * notes), pdf-empty.pdf (no rows, no bank).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { renderReportPdf } from '../src/export/reportPdf';
import { billSampleReport } from '../tests/helpers/billSample';

const out = resolve(process.argv[2] ?? './sample-out');
const signature = new Uint8Array(
  readFileSync(resolve('tests/fixtures/bill-signature.jpeg')),
);

mkdirSync(out, { recursive: true });

const marathi = billSampleReport(6, signature, 3);
const { bank: _bank, ...noBank } = billSampleReport(6, signature);

void _bank;

const files: Array<[string, Uint8Array]> = [
  ['pdf-6col.pdf', await renderReportPdf(billSampleReport(6, signature))],
  ['pdf-9col.pdf', await renderReportPdf(billSampleReport(9, signature))],
  ['pdf-long.pdf', await renderReportPdf(billSampleReport(9, signature, 40))],
  [
    'pdf-marathi.pdf',
    await renderReportPdf({
      ...marathi,
      subject: { employeeName: 'आशा पाटील', employeeCode: 'EMP-001' },
      rows: marathi.rows.map((row) => ({
        ...row,
        description: 'साइटनुसार एकूण काम — रस्ता सर्वेक्षण आणि पातळी तपासणी',
      })),
      totals: { ...marathi.totals, expensePaise: 250075 },
      pending: { amountPaise: 1000, workEntries: 4 },
      notes: ['टीप: ही आकडेवारी अंतिम नाही. Check before paying.'],
    }),
  ],
  [
    'pdf-empty.pdf',
    await renderReportPdf({ ...noBank, rows: [], totals: {} }),
  ],
];

for (const [name, bytes] of files) {
  writeFileSync(resolve(out, name), bytes);
  process.stdout.write(`wrote ${resolve(out, name)} (${bytes.length} bytes)\n`);
}
