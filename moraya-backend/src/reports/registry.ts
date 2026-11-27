
import type { ReportDefinition } from './core';
import { workReports } from './work';
import { expenseIncomeReports } from './expenseIncome';
import { salaryReports } from './salary';
import { financialReports } from './financial';

export const REPORTS: ReportDefinition[] = [
  ...workReports,
  ...expenseIncomeReports,
  ...salaryReports,
  ...financialReports,
];

export function getReport(
  key: string,
): ReportDefinition | undefined {
  return REPORTS.find((report) => report.key === key);
}
