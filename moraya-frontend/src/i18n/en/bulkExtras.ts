// Text for the extra bulk actions: Work Entries / Site / Employee work tabs use
// the existing approvals.* text; this file holds the rest.
const bulkExtras = {
  'bulk.skippedNote': '{n} selected will be skipped.',
  'bulk.progress': '{done} of {total} done',
  'bulk.reason': 'Reason (5–300 characters)',

  'salary.payAllPending': 'Pay all pending ({n})',
  'salary.fixedSelect': 'Select',
  'salary.fixedBulkSet': 'Set salary',
  'salary.fixedBulkTitle': 'Set the same fixed salary',
  'salary.fixedBulkCount': 'Employees selected: {n}',
  'salary.fixedBulkRule':
    'This applies from this month. Older months stay the same. To remove a fixed salary, change that employee on their own.',
  'salary.fixedBulkResult': 'Done: {done}. Not done: {failed}.',
  'salary.fixedBulkFailed': 'Not done',

  'advance.select': 'Select',
  'advance.bulkDelete': 'Delete selected',
  'advance.bulkDeleteTitle': 'Delete selected advances',
  'advance.bulkDeleteMessage': 'Delete {n} selected advances?',
  'advance.bulkResult': 'Deleted: {done}. Not done: {failed}.',
  'advance.bulkFailed': 'Not deleted',

  'expenses.select': 'Select',
  'expenses.bulkVoid': 'Void selected',
  'expenses.bulkVoidTitle': 'Void selected expenses',
  'expenses.bulkVoidMessage':
    'This reason is saved for all {n} selected expenses. The work entries stay as they are.',
  'expenses.bulkResult': 'Voided: {done}. Not done: {failed}.',
  'expenses.bulkFailed': 'Not voided',

  'employees.select': 'Select',
  'employees.bulkActivate': 'Activate',
  'employees.bulkDeactivate': 'Deactivate',
  'employees.bulkActivateTitle': 'Activate selected employees',
  'employees.bulkActivateMessage': 'Activate {n} inactive employees?',
  'employees.bulkDeactivateTitle': 'Deactivate selected employees',
  'employees.bulkDeactivateMessage':
    'This reason is saved for all {n} employees. They will not be able to sign in.',
  'employees.bulkResult': 'Done: {done}. Not done: {failed}.',
  'employees.bulkFailed': 'Not done',

  'sites.select': 'Select',
  'sites.bulkActivate': 'Activate',
  'sites.bulkDeactivate': 'Deactivate',
  'sites.bulkActivateTitle': 'Activate selected sites',
  'sites.bulkActivateMessage':
    'Activate {n} sites? A completed site needs a reason, so activate it from its own page.',
  'sites.bulkDeactivateTitle': 'Deactivate selected sites',
  'sites.bulkDeactivateMessage': 'This reason is saved for all {n} sites.',
  'sites.bulkResult': 'Done: {done}. Not done: {failed}.',
  'sites.bulkFailed': 'Not done',
};

export default bulkExtras;
