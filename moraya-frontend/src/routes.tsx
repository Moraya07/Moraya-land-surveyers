
import {
  lazy,
  Suspense,
  type ReactNode,
} from 'react';

import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import { useLocation } from 'react-router-dom';

import { useAuth } from './api/session';
import { destinationFor, roleHome } from './lib/roleHome';

import {
  RequireAuth,
  RequireAdmin,
  RequireWorker,
  RequirePermission,
  RequireMainAdmin,
  RequireSalaryVisible,
} from './components/layout/Guards';

import { AdminLayout } from './components/layout/AdminLayout';
import { Splash } from './components/layout/Splash';
import { WorkerLayout } from './components/layout/WorkerLayout';

import { NoAccessPage } from './pages/NoAccessPage';
import { NotFoundPage } from './pages/NotFoundPage';

import { SkeletonBlock } from './components/data/States';

/* PUBLIC */

const LandingPage = lazy(() =>
  import('./pages/public/LandingPage').then((m) => ({
    default: m.LandingPage,
  })),
);

const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({
    default: m.LoginPage,
  })),
);

const ResetPasswordPage = lazy(() =>
  import('./pages/auth/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
);

/* SHARED */

const ProfilePage = lazy(() =>
  import('./pages/profile/ProfilePage').then((m) => ({
    default: m.ProfilePage,
  })),
);

const ChangePasswordPage = lazy(() =>
  import('./pages/profile/ChangePasswordPage').then((m) => ({
    default: m.ChangePasswordPage,
  })),
);

/* ADMIN: DASHBOARD */

const AdminDashboardPage = lazy(() =>
  import('./pages/admin/dashboard/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
);

/* ADMIN: EMPLOYEES */

const EmployeesPage = lazy(() =>
  import('./pages/admin/employees/EmployeesPage').then((m) => ({
    default: m.EmployeesPage,
  })),
);

const AddEmployeePage = lazy(() =>
  import('./pages/admin/employees/AddEmployeePage').then((m) => ({
    default: m.AddEmployeePage,
  })),
);

const EmployeeDetailsPage = lazy(() =>
  import('./pages/admin/employees/EmployeeDetailsPage').then((m) => ({
    default: m.EmployeeDetailsPage,
  })),
);

/* ADMIN: SITES */

const SitesPage = lazy(() =>
  import('./pages/admin/sites/SitesPage').then((m) => ({
    default: m.SitesPage,
  })),
);

const AddSitePage = lazy(() =>
  import('./pages/admin/sites/AddSitePage').then((m) => ({
    default: m.AddSitePage,
  })),
);

const SiteDetailsPage = lazy(() =>
  import('./pages/admin/sites/SiteDetailsPage').then((m) => ({
    default: m.SiteDetailsPage,
  })),
);

/* ADMIN: WORK */

const WorkEntriesPage = lazy(() =>
  import('./pages/admin/work/WorkEntriesPage').then((m) => ({
    default: m.WorkEntriesPage,
  })),
);

const WorkEntryDetailsPage = lazy(() =>
  import('./pages/admin/work/WorkEntryDetailsPage').then((m) => ({
    default: m.WorkEntryDetailsPage,
  })),
);

const AdminEditWorkEntryPage = lazy(() =>
  import('./pages/admin/work/AdminEditWorkEntryPage').then((m) => ({
    default: m.AdminEditWorkEntryPage,
  })),
);

const ApprovalsPage = lazy(() =>
  import('./pages/admin/work/ApprovalsPage').then((m) => ({
    default: m.ApprovalsPage,
  })),
);

/* ADMIN: EXPENSES */

const ExpensesPage = lazy(() =>
  import('./pages/admin/expenses/ExpensesPage').then((m) => ({
    default: m.ExpensesPage,
  })),
);

const ExpenseDetailsPage = lazy(() =>
  import('./pages/admin/expenses/ExpenseDetailsPage').then((m) => ({
    default: m.ExpenseDetailsPage,
  })),
);

/* ADMIN: INCOME */

const IncomePage = lazy(() =>
  import('./pages/admin/income/IncomePage').then((m) => ({
    default: m.IncomePage,
  })),
);

const AddIncomePage = lazy(() =>
  import('./pages/admin/income/AddIncomePage').then((m) => ({
    default: m.AddIncomePage,
  })),
);

const IncomeDetailsPage = lazy(() =>
  import('./pages/admin/income/IncomeDetailsPage').then((m) => ({
    default: m.IncomeDetailsPage,
  })),
);

/* ADMIN: SALARY */

const SalaryPage = lazy(() =>
  import('./pages/admin/salary/SalaryPage').then((m) => ({
    default: m.SalaryPage,
  })),
);

const AddSalaryPage = lazy(() =>
  import('./pages/admin/salary/AddSalaryPage').then((m) => ({
    default: m.AddSalaryPage,
  })),
);

const SalaryDetailsPage = lazy(() =>
  import('./pages/admin/salary/SalaryDetailsPage').then((m) => ({
    default: m.SalaryDetailsPage,
  })),
);

/* ADMIN: INVOICES */

const InvoicesPage = lazy(() =>
  import('./pages/admin/invoices/InvoicesPage').then((m) => ({
    default: m.InvoicesPage,
  })),
);

const CreateInvoicePage = lazy(() =>
  import('./pages/admin/invoices/CreateInvoicePage').then((m) => ({
    default: m.CreateInvoicePage,
  })),
);

const InvoiceDetailsPage = lazy(() =>
  import('./pages/admin/invoices/InvoiceDetailsPage').then((m) => ({
    default: m.InvoiceDetailsPage,
  })),
);

const InvoicePrintPage = lazy(() =>
  import('./pages/admin/invoices/InvoicePrintPage').then((m) => ({
    default: m.InvoicePrintPage,
  })),
);

/* ADMIN: USERS */

const UsersPage = lazy(() =>
  import('./pages/admin/users/UsersPage').then((m) => ({
    default: m.UsersPage,
  })),
);

const UserDetailsPage = lazy(() =>
  import('./pages/admin/users/UserDetailsPage').then((m) => ({
    default: m.UserDetailsPage,
  })),
);

const PermissionEditorPage = lazy(() =>
  import('./pages/admin/users/PermissionEditorPage').then((m) => ({
    default: m.PermissionEditorPage,
  })),
);

/* ADMIN: REPORTS */

const ReportsPage = lazy(() =>
  import('./pages/admin/reports/ReportsPage').then((m) => ({
    default: m.ReportsPage,
  })),
);

const ReportBuilderPage = lazy(() =>
  import('./pages/admin/reports/ReportBuilderPage').then((m) => ({
    default: m.ReportBuilderPage,
  })),
);

const ReportPreviewPage = lazy(() =>
  import('./pages/admin/reports/ReportPreviewPage').then((m) => ({
    default: m.ReportPreviewPage,
  })),
);

/* ADMIN: AUDIT */

const AuditLogsPage = lazy(() =>
  import('./pages/admin/audit/AuditLogsPage').then((m) => ({
    default: m.AuditLogsPage,
  })),
);

const AuditLogDetailsPage = lazy(() =>
  import('./pages/admin/audit/AuditLogDetailsPage').then((m) => ({
    default: m.AuditLogDetailsPage,
  })),
);

/* ADMIN: SETTINGS */

const SettingsPage = lazy(() =>
  import('./pages/admin/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
);

/* WORKER */

const WorkerDashboardPage = lazy(() =>
  import('./pages/worker/WorkerDashboardPage').then((m) => ({
    default: m.WorkerDashboardPage,
  })),
);

const AddWorkEntryPage = lazy(() =>
  import('./pages/worker/AddWorkEntryPage').then((m) => ({
    default: m.AddWorkEntryPage,
  })),
);

const MyWorkPage = lazy(() =>
  import('./pages/worker/MyWorkPage').then((m) => ({
    default: m.MyWorkPage,
  })),
);

const WorkerWorkDetailsPage = lazy(() =>
  import('./pages/worker/WorkerWorkDetailsPage').then((m) => ({
    default: m.WorkerWorkDetailsPage,
  })),
);

const ChangesRequestedPage = lazy(() =>
  import('./pages/worker/ChangesRequestedPage').then((m) => ({
    default: m.ChangesRequestedPage,
  })),
);

const EditResubmitWorkPage = lazy(() =>
  import('./pages/worker/EditResubmitWorkPage').then((m) => ({
    default: m.EditResubmitWorkPage,
  })),
);

const MyExpensesPage = lazy(() =>
  import('./pages/worker/MyExpensesPage').then((m) => ({
    default: m.MyExpensesPage,
  })),
);

const WorkerExpenseDetailsPage = lazy(() =>
  import('./pages/worker/WorkerExpenseDetailsPage').then((m) => ({
    default: m.WorkerExpenseDetailsPage,
  })),
);

const AdminAddWorkEntryPage = lazy(() =>
  import('./pages/admin/work/AdminAddWorkEntryPage').then((m) => ({
    default: m.AdminAddWorkEntryPage,
  })),
);

const MySitesPage = lazy(() =>
  import('./pages/worker/MySitesPage').then((m) => ({
    default: m.MySitesPage,
  })),
);

const WorkerSiteDetailsPage = lazy(() =>
  import('./pages/worker/WorkerSiteDetailsPage').then((m) => ({
    default: m.WorkerSiteDetailsPage,
  })),
);

const MySalaryPage = lazy(() =>
  import('./pages/worker/MySalaryPage').then((m) => ({
    default: m.MySalaryPage,
  })),
);

const WorkerSalaryDetailsPage = lazy(() =>
  import('./pages/worker/WorkerSalaryDetailsPage').then((m) => ({
    default: m.WorkerSalaryDetailsPage,
  })),
);

function PageFallback() {
  return (
    <div
      className="mx-auto flex w-full max-w-3xl flex-col gap-4 py-4"
      aria-label="Loading page"
    >
      <SkeletonBlock h="h-7" w="w-1/3" />
      <SkeletonBlock h="h-4" w="w-2/3" />
      <SkeletonBlock h="h-40" />
      <SkeletonBlock h="h-24" />
    </div>
  );
}

function Page({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<PageFallback />}>
      {children}
    </Suspense>
  );
}

function LoginRoute() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Splash />;
  }

  if (status === 'authenticated' && user) {
    return (
      <Navigate
        to={destinationFor(location.search, user.role)}
        replace
      />
    );
  }

  return (
    <Page>
      <LoginPage />
    </Page>
  );
}

/*
 * "/" is the public landing page only for visitors.
 * Anyone signed in goes straight to their own home.
 */
function HomeRoute() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <Splash />;
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={roleHome(user.role)} replace />;
  }

  return (
    <Page>
      <LandingPage />
    </Page>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      {/* PUBLIC */}

      <Route path="/" element={<HomeRoute />} />

      <Route path="/login" element={<LoginRoute />} />

      <Route
        path="/reset-password"
        element={<Page><ResetPasswordPage /></Page>}
      />

      {/* AUTHENTICATED */}

      <Route element={<RequireAuth />}>
        {/* ADMIN */}

        <Route element={<RequireAdmin />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route
              index
              element={<Page><AdminDashboardPage /></Page>}
            />

            <Route
              path="employees"
              element={
                <RequirePermission any={['employee_management']}>
                  <Page><EmployeesPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="employees/new"
              element={
                <RequirePermission any={['employee_management']}>
                  <Page><AddEmployeePage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="employees/:id"
              element={
                <RequirePermission any={['employee_management']}>
                  <Page><EmployeeDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="sites"
              element={<Page><SitesPage /></Page>}
            />

            <Route
              path="sites/new"
              element={
                <RequirePermission any={['site_management']}>
                  <Page><AddSitePage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="sites/:id"
              element={<Page><SiteDetailsPage /></Page>}
            />

            <Route
              path="work/new"
              element={<Page><AdminAddWorkEntryPage /></Page>}
            />

            <Route
              path="work"
              element={
                <RequirePermission any={['work_expense_view', 'verification']}>
                  <Page><WorkEntriesPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="work/:id"
              element={
                <RequirePermission any={['work_expense_view', 'verification']}>
                  <Page><WorkEntryDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="work/:id/edit"
              element={
                <RequirePermission any={['verification']}>
                  <Page><AdminEditWorkEntryPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="approvals"
              element={
                <RequirePermission any={['verification']}>
                  <Page><ApprovalsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="expenses"
              element={
                <RequirePermission any={['work_expense_view', 'verification']}>
                  <Page><ExpensesPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="expenses/:id"
              element={
                <RequirePermission any={['work_expense_view', 'verification']}>
                  <Page><ExpenseDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="income"
              element={
                <RequirePermission any={['income_management']}>
                  <Page><IncomePage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="income/new"
              element={
                <RequirePermission any={['income_management']}>
                  <Page><AddIncomePage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="income/:id"
              element={
                <RequirePermission any={['income_management']}>
                  <Page><IncomeDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="salary"
              element={
                <RequirePermission any={['salary_management']}>
                  <Page><SalaryPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="salary/new"
              element={
                <RequirePermission any={['salary_management']}>
                  <Page><AddSalaryPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="salary/:id"
              element={
                <RequirePermission any={['salary_management']}>
                  <Page><SalaryDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="invoices"
              element={
                <RequirePermission any={['billing_management']}>
                  <Page><InvoicesPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="invoices/new"
              element={
                <RequirePermission any={['billing_management']}>
                  <Page><CreateInvoicePage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="invoices/:id/edit"
              element={
                <RequirePermission any={['billing_management']}>
                  <Page><CreateInvoicePage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="invoices/:id/print"
              element={
                <RequirePermission any={['billing_management']}>
                  <Page><InvoicePrintPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="invoices/:id"
              element={
                <RequirePermission any={['billing_management']}>
                  <Page><InvoiceDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="users"
              element={
                <RequireMainAdmin>
                  <Page><UsersPage /></Page>
                </RequireMainAdmin>
              }
            />

            <Route
              path="users/:id"
              element={
                <RequireMainAdmin>
                  <Page><UserDetailsPage /></Page>
                </RequireMainAdmin>
              }
            />

            <Route
              path="users/:id/permissions"
              element={
                <RequireMainAdmin>
                  <Page><PermissionEditorPage /></Page>
                </RequireMainAdmin>
              }
            />

            <Route
              path="reports"
              element={
                <RequirePermission any={['report_view']}>
                  <Page><ReportsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="reports/:key"
              element={
                <RequirePermission any={['report_view']}>
                  <Page><ReportBuilderPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="reports/:key/preview"
              element={
                <RequirePermission any={['report_view']}>
                  <Page><ReportPreviewPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="audit"
              element={
                <RequirePermission any={['audit_view']}>
                  <Page><AuditLogsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="audit/:id"
              element={
                <RequirePermission any={['audit_view']}>
                  <Page><AuditLogDetailsPage /></Page>
                </RequirePermission>
              }
            />

            <Route
              path="settings"
              element={
                <RequireMainAdmin>
                  <Page><SettingsPage /></Page>
                </RequireMainAdmin>
              }
            />

            <Route
              path="profile"
              element={<Page><ProfilePage /></Page>}
            />

            <Route
              path="change-password"
              element={<Page><ChangePasswordPage /></Page>}
            />
          </Route>
        </Route>

        {/* WORKER */}

        <Route element={<RequireWorker />}>
        <Route path="/worker" element={<WorkerLayout />}>
          <Route
            index
            element={<Page><WorkerDashboardPage /></Page>}
          />

          <Route
            path="add"
            element={<Page><AddWorkEntryPage /></Page>}
          />

          <Route
            path="work"
            element={<Page><MyWorkPage /></Page>}
          />

          <Route
            path="work/:id/edit"
            element={<Page><EditResubmitWorkPage /></Page>}
          />

          <Route
            path="work/:id"
            element={<Page><WorkerWorkDetailsPage /></Page>}
          />

          <Route
            path="changes"
            element={<Page><ChangesRequestedPage /></Page>}
          />

          <Route
            path="expenses"
            element={<Page><MyExpensesPage /></Page>}
          />

          <Route
            path="expenses/:id"
            element={<Page><WorkerExpenseDetailsPage /></Page>}
          />

          <Route
            path="sites"
            element={<Page><MySitesPage /></Page>}
          />

          <Route
            path="sites/:id"
            element={<Page><WorkerSiteDetailsPage /></Page>}
          />

          <Route element={<RequireSalaryVisible />}>
            <Route
              path="salary"
              element={<Page><MySalaryPage /></Page>}
            />

            <Route
              path="salary/:id"
              element={<Page><WorkerSalaryDetailsPage /></Page>}
            />
          </Route>

          <Route
            path="profile"
            element={<Page><ProfilePage /></Page>}
          />

          <Route
            path="change-password"
            element={<Page><ChangePasswordPage /></Page>}
          />
        </Route>
        </Route>
      </Route>

      <Route
        path="/no-access"
        element={<NoAccessPage />}
      />

      <Route
        path="*"
        element={<NotFoundPage />}
      />
    </Routes>
  );
}
