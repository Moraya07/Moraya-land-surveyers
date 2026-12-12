import {
  Home,
  ClipboardCheck,
  Briefcase,
  Users,
  MapPin,
  Receipt,
  Wallet,
  FileText,
  Banknote,
  ChartBar,
  ShieldCheck,
  Settings,
  Plus,
  Clock,
  FolderOpen,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

import type { Permission } from '../../api/types';

export interface NavItem {
  key: string;
  path: string;
  icon: LucideIcon;
  tab?: boolean;
}

export type CanPermission = (...permissions: Permission[]) => boolean;

export function getAdminNav(
  can: CanPermission,
  isMainAdmin: boolean,
): NavItem[] {
  const items: NavItem[] = [
    {
      key: 'nav.home',
      path: '/admin',
      icon: Home,
      tab: true,
    },
    {
      key: 'nav.approvals',
      path: '/admin/approvals',
      icon: ClipboardCheck,
      tab: true,
    },
    {
      key: 'nav.work',
      path: '/admin/work',
      icon: Briefcase,
      tab: true,
    },
    {
      key: 'nav.addWork',
      path: '/admin/work/new',
      icon: Plus,
    },
    {
      key: 'nav.employees',
      path: '/admin/employees',
      icon: Users,
    },
    {
      key: 'nav.sites',
      path: '/admin/sites',
      icon: MapPin,
      tab: true,
    },
    {
      key: 'nav.expenses',
      path: '/admin/expenses',
      icon: Receipt,
    },
    {
      key: 'nav.income',
      path: '/admin/income',
      icon: Wallet,
    },
    {
      key: 'nav.billing',
      path: '/admin/invoices',
      icon: FileText,
    },
    {
      key: 'nav.salary',
      path: '/admin/salary',
      icon: Banknote,
    },
    {
      key: 'nav.reports',
      path: '/admin/reports',
      icon: ChartBar,
    },
    {
      key: 'nav.users',
      path: '/admin/users',
      icon: Users,
    },
    {
      key: 'nav.audit',
      path: '/admin/audit',
      icon: ShieldCheck,
    },
    {
      key: 'nav.settings',
      path: '/admin/settings',
      icon: Settings,
    },
  ];

  return items.filter((item) => {
    switch (item.key) {
      case 'nav.approvals':
        return can('verification');

      case 'nav.work':
      case 'nav.expenses':
        return can('work_expense_view', 'verification');

      case 'nav.employees':
        return can('employee_management');

      case 'nav.income':
        return can('income_management');

      case 'nav.billing':
        return can('billing_management');

      case 'nav.salary':
        return can('salary_management');

      case 'nav.reports':
        return can('report_view');

      case 'nav.users':
      case 'nav.settings':
        return isMainAdmin;

      case 'nav.audit':
        return can('audit_view');

      default:
        return true;
    }
  });
}

export function computeAdminTabs(
  items: NavItem[],
): NavItem[] {
  const home = items.find(
    (item) => item.key === 'nav.home',
  );

  const candidates = [
    'nav.approvals',
    'nav.work',
    'nav.sites',
  ];

  const selected = candidates
    .map((key) => items.find((item) => item.key === key))
    .filter((item): item is NavItem => Boolean(item))
    .slice(0, 2);

  return [
    ...(home ? [home] : []),
    ...selected,
  ];
}

export function getWorkerNav(
  salaryVisible: boolean,
): NavItem[] {
  const items: NavItem[] = [
    {
      key: 'nav.home',
      path: '/worker',
      icon: Home,
      tab: true,
    },
    {
      key: 'nav.addWork',
      path: '/worker/add',
      icon: Plus,
      tab: true,
    },
    {
      key: 'nav.myWork',
      path: '/worker/work',
      icon: Briefcase,
      tab: true,
    },
    {
      key: 'nav.myExpenses',
      path: '/worker/expenses',
      icon: Receipt,
    },
    {
      key: 'nav.mySites',
      path: '/worker/sites',
      icon: FolderOpen,
    },
    {
      key: 'nav.mySalary',
      path: '/worker/salary',
      icon: Banknote,
    },
    {
      key: 'nav.changesRequested',
      path: '/worker/changes',
      icon: Clock,
    },
    {
      key: 'nav.profile',
      path: '/worker/profile',
      icon: UserRound,
    },
  ];

  return items.filter(
    (item) =>
      item.key !== 'nav.mySalary' || salaryVisible,
  );
}