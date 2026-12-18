
import type { Hono } from 'hono';
import type { AppEnv } from './types/env';

import { ok } from './lib/response';
import { requireAuth } from './middleware/auth';

import { authRoutes } from './modules/auth/routes';
import { meRoutes } from './modules/auth/meRoutes';
import { employeesRoutes } from './modules/employees/routes';
import { usersRoutes } from './modules/users/routes';
import { sitesRoutes } from './modules/sites/routes';
import { workRoutes } from './modules/work/routes';
import { verificationRoutes } from './modules/verification/routes';
import { workActionsRoutes } from './modules/verification/actionsRoutes';
import { expensesRoutes } from './modules/expenses/routes';
import { incomeRoutes } from './modules/income/routes';
import { salaryRoutes } from './modules/salary/routes';
import { advanceRoutes } from './modules/advances/routes';
import { invoicesRoutes } from './modules/invoices/routes';
import { workerRoutes } from './modules/worker/routes';
import { dashboardRoutes } from './modules/dashboard/routes';
import { settingsRoutes, signatureRoutes } from './modules/settings/routes';
import { auditRoutes } from './modules/audit/routes';
import { reportsRoutes } from './reports/routes';
import { exportRoutes } from './export/routes';
import { leadsRoutes } from './modules/leads/routes';
import { photoRoutes } from './modules/photo/routes';

export function registerRoutes(app: Hono<AppEnv>): void {
  app.get('/api/health', (c) =>
    ok(c, {
      status: 'ok',
      time: new Date().toISOString(),
    }),
  );

  app.route('/api/auth', authRoutes);
  // Public website form: no sign-in, so it must stay above requireAuth.
  app.route('/api/public/leads', leadsRoutes);
  app.use('/api/*', requireAuth);

  // photoRoutes: /api/me/photo, /api/employees/:id/photo
  app.route('/api', photoRoutes);
  app.route('/api/me', meRoutes);
  app.route('/api/employees', employeesRoutes);
  app.route('/api', usersRoutes);
  app.route('/api/sites', sitesRoutes);
  app.route('/api/work-entries', workRoutes);
  app.route('/api/verification', verificationRoutes);
  app.route('/api/work-entries', workActionsRoutes);
  app.route('/api/expenses', expensesRoutes);
  app.route('/api/income', incomeRoutes);
  app.route('/api/salary', salaryRoutes);
  app.route('/api/advances', advanceRoutes);
  app.route('/api/invoices', invoicesRoutes);
  app.route('/api/worker', workerRoutes);

  // Previously defined but never mounted.
  // dashboardRoutes: /api/admin/dashboard, /api/worker/dashboard
  app.route('/api', dashboardRoutes);
  app.route('/api/settings', settingsRoutes);
  app.route('/api/signature', signatureRoutes);
  app.route('/api/audit-logs', auditRoutes);
  app.route('/api/reports', reportsRoutes);
  // exportRoutes: /api/reports/:reportKey/export, /api/invoices/:id/export
  app.route('/api', exportRoutes);
}
