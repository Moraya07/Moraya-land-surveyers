import type { ReportResult } from '../../src/reports/core';

/**
 * Sample report built from the data of the bill sheet (INVOICE_MS_25.xlsx):
 * same company, bank details, note and client / site. Used by the Excel
 * export tests and by scripts/makeBillSampleXlsx.ts (compare with the sheet).
 *
 * columns = 6: the bill's own columns (Sr. No., Work Description, Qty, Unit,
 *             Rate, Amount).
 * columns = 9: the same plus Received / Pending / Status, so the block spans
 *             B:J like the sheet and cell addresses line up one to one.
 */
export function billSampleReport(
  columns: 6 | 9 = 6,
  signature: Uint8Array | null = null,
  rowCount = 1,
): ReportResult {
  const base: ReportResult['columns'] = [
    { key: 'srNo', label: 'Sr. No.', align: 'center', type: 'number' },
    { key: 'description', label: 'Work Description', align: 'left', type: 'text' },
    { key: 'qty', label: 'Qty', align: 'center', type: 'number' },
    { key: 'unit', label: 'Unit', align: 'center', type: 'text' },
    { key: 'ratePaise', label: 'Rate', align: 'right', type: 'money' },
    { key: 'amountPaise', label: 'Amount', align: 'right', type: 'money' },
  ];

  const extra: ReportResult['columns'] = [
    { key: 'receivedPaise', label: 'Received', align: 'right', type: 'money' },
    { key: 'pendingPaise', label: 'Pending', align: 'right', type: 'money' },
    { key: 'status', label: 'Status', align: 'center', type: 'status' },
  ];

  const rows: ReportResult['rows'] = [];
  let qtyTotal = 0;
  let amountTotal = 0;
  let receivedTotal = 0;
  let pendingTotal = 0;
  let rateTotal = 0;

  for (let index = 0; index < rowCount; index += 1) {
    const qty = 7 + index;
    const ratePaise = 500000;
    const amountPaise = qty * ratePaise;
    const receivedPaise = index % 2 === 0 ? amountPaise : 1250050;

    rows.push({
      srNo: index + 1,
      description: 'ROAD SURVEY,CENTER LINE MARKING & LEVEL CHECKING.',
      qty,
      unit: 'VISIT',
      ratePaise,
      amountPaise,
      receivedPaise,
      pendingPaise: amountPaise - receivedPaise,
      status: index % 2 === 0 ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
    });

    qtyTotal += qty;
    rateTotal += ratePaise;
    amountTotal += amountPaise;
    receivedTotal += receivedPaise;
    pendingTotal += amountPaise - receivedPaise;
  }

  return {
    reportKey: 'overall-work-site',
    title: 'Overall Work by Site: Income + Expense',
    generatedAt: '2026-09-20T09:30:00.000Z',
    official: true,
    period: { from: '2026-09-01', to: '2026-09-30', label: 'September 2026' },
    filters: {
      period: 'this-month',
      from: '2026-09-01',
      to: '2026-09-30',
      label: 'September 2026',
      siteId: 'x',
    },
    subject: {
      clientName: 'BAJARE ASSOCIATES',
      siteName: 'PANDHVDAND ROAD N0 -16',
    },
    columns: columns === 9 ? [...base, ...extra] : base,
    rows,
    totals: {
      qty: qtyTotal,
      ratePaise: rateTotal,
      amountPaise: amountTotal,
      ...(columns === 9
        ? { receivedPaise: receivedTotal, pendingPaise: pendingTotal }
        : {}),
    },
    pending: null,
    notes: [],
    company: {
      name: 'MORAYA LAND SURVEYORS',
      servicesLine:
        'Survey by Electronic total station and G.P.S. Road, water supply and Irrigation',
      address:
        'SR. NO. 85/1/13B PARESH TOWER FL.NO 401 SHIVANE, KAMTHE WASTI  PUNE, PUNE 411023.',
      mobiles: ['7348908461', '6360451012'],
      pan: 'EJUPP2550P',
      email: 'sachinpingle89@gmail.com',
      gstin: null,
    },
    bank: {
      accountHolder: 'MORAYA LAND SURVEYORS',
      bankName:
        'SHIKSHAN MAHARSHI DNYANDEV MOHEKAR MULTISTATE CO-OPERATIVE CREDIT SOCIETY LTD. MOHA',
      accountNumber: '000101607000001194',
      ifsc: 'RATN0000060',
      branch: 'ITKUR',
      upiId: null,
    },
    contactNote:
      'Note:- If you have any question concerning this quotation contact -7348908461',
    signatureImage: signature
      ? { contentType: 'image/jpeg', bytes: signature }
      : null,
  } as ReportResult;
}
