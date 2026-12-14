// अतिरिक्त बल्क कृतींसाठी मजकूर. वर्क एन्ट्रीज / साइट / कर्मचारी वर्क टॅबमध्ये
// आधीचा approvals.* मजकूर वापरला आहे; बाकी इथे आहे.
const bulkExtras = {
  'bulk.skippedNote': 'निवडलेल्यांपैकी {n} वगळले जातील.',
  'bulk.progress': '{total} पैकी {done} झाले',
  'bulk.reason': 'कारण (५–३०० अक्षरे)',

  'salary.payAllPending': 'सर्व बाकी द्या ({n})',
  'salary.fixedSelect': 'निवडा',
  'salary.fixedBulkSet': 'पगार ठरवा',
  'salary.fixedBulkTitle': 'सर्वांसाठी तोच ठरावीक पगार',
  'salary.fixedBulkCount': 'निवडलेले कर्मचारी: {n}',
  'salary.fixedBulkRule':
    'हा बदल या महिन्यापासून लागू होतो. जुने महिने तसेच राहतात. ठरावीक पगार बंद करायचा असेल तर त्या कर्मचाऱ्याचा पगार वेगळा बदला.',
  'salary.fixedBulkResult': 'झाले: {done}. झाले नाहीत: {failed}.',
  'salary.fixedBulkFailed': 'झाले नाहीत',

  'advance.select': 'निवडा',
  'advance.bulkDelete': 'निवडलेले हटवा',
  'advance.bulkDeleteTitle': 'निवडलेले अ‍ॅडव्हान्स हटवा',
  'advance.bulkDeleteMessage': 'निवडलेले {n} अ‍ॅडव्हान्स हटवायचे?',
  'advance.bulkResult': 'हटवले: {done}. झाले नाहीत: {failed}.',
  'advance.bulkFailed': 'हटवले नाहीत',

  'expenses.select': 'निवडा',
  'expenses.bulkVoid': 'निवडलेले रद्द करा',
  'expenses.bulkVoidTitle': 'निवडलेले खर्च रद्द करा',
  'expenses.bulkVoidMessage':
    'हे कारण निवडलेल्या सर्व {n} खर्चांसाठी जतन होईल. वर्क एन्ट्री तशाच राहतात.',
  'expenses.bulkResult': 'रद्द केले: {done}. झाले नाहीत: {failed}.',
  'expenses.bulkFailed': 'रद्द केले नाहीत',

  'employees.select': 'निवडा',
  'employees.bulkActivate': 'सुरू करा',
  'employees.bulkDeactivate': 'बंद करा',
  'employees.bulkActivateTitle': 'निवडलेले कर्मचारी सुरू करा',
  'employees.bulkActivateMessage': 'बंद असलेले {n} कर्मचारी सुरू करायचे?',
  'employees.bulkDeactivateTitle': 'निवडलेले कर्मचारी बंद करा',
  'employees.bulkDeactivateMessage':
    'हे कारण सर्व {n} कर्मचाऱ्यांसाठी जतन होईल. ते साइन इन करू शकणार नाहीत.',
  'employees.bulkResult': 'झाले: {done}. झाले नाहीत: {failed}.',
  'employees.bulkFailed': 'झाले नाहीत',

  'sites.select': 'निवडा',
  'sites.bulkActivate': 'सुरू करा',
  'sites.bulkDeactivate': 'बंद करा',
  'sites.bulkActivateTitle': 'निवडलेल्या साइट्स सुरू करा',
  'sites.bulkActivateMessage':
    '{n} साइट्स सुरू करायच्या? पूर्ण झालेल्या साइटसाठी कारण लागते, ती तिच्या स्वतःच्या पानावरून सुरू करा.',
  'sites.bulkDeactivateTitle': 'निवडलेल्या साइट्स बंद करा',
  'sites.bulkDeactivateMessage': 'हे कारण सर्व {n} साइट्ससाठी जतन होईल.',
  'sites.bulkResult': 'झाले: {done}. झाले नाहीत: {failed}.',
  'sites.bulkFailed': 'झाले नाहीत',
};

export default bulkExtras;
