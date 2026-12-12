import { salaryReports } from '../../src/reports/salary';

export function reportRegistry(key: string) {
  const report = salaryReports.find((item) => item.key === key);
  if (!report) throw new Error(`Unknown report ${key}`);
  return report;
}
