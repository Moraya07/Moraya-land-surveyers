/**
 * Writes sample report workbooks built from the bill's own data, to compare
 * them with INVOICE_MS_25.xlsx:
 *
 *   npx vite-node scripts/makeBillSampleXlsx.ts <out-dir>
 *   python3 scripts/compare_bill_xlsx.py <out-dir>/sample-9col.xlsx
 *
 * Files: sample-9col.xlsx (block B:J, same cell addresses as the sheet),
 * sample-6col.xlsx (the bill's own 6 columns), sample-long.xlsx (40 rows).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { renderReportXlsx } from '../src/export/xlsx';
import { billSampleReport } from '../tests/helpers/billSample';

const out = resolve(process.argv[2] ?? './sample-out');
const signature = new Uint8Array(
  readFileSync(resolve('tests/fixtures/bill-signature.jpeg')),
);

mkdirSync(out, { recursive: true });

const files: Array<[string, Uint8Array]> = [
  ['sample-9col.xlsx', renderReportXlsx(billSampleReport(9, signature))],
  ['sample-6col.xlsx', renderReportXlsx(billSampleReport(6, signature))],
  ['sample-long.xlsx', renderReportXlsx(billSampleReport(9, signature, 40))],
];

for (const [name, bytes] of files) {
  writeFileSync(resolve(out, name), bytes);
  process.stdout.write(`wrote ${resolve(out, name)} (${bytes.length} bytes)\n`);
}
