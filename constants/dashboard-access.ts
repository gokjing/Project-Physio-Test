export const DASHBOARD_ACCESS_MODULES = [
  {
    title: 'Performance',
    pages: [
      { href: '/performance/overview', label: 'YTD Overview', permission: 'analytics.overview.read' },
      { href: '/performance/daily', label: 'MTD Overview', permission: 'analytics.daily.read' },
      { href: '/performance/therapists', label: 'Practitioner Productivity', permission: 'analytics.therapists.read' },
      { href: '/performance/clients-profile', label: 'Clients Profile', permission: 'analytics.clients_profile.read' },
      { href: '/performance/insights', label: 'Insights', permission: 'analytics.insights.read' },
    ],
    actionPermissions: [],
  },
  {
    title: 'Operations',
    pages: [
      { href: '/operations/daily', label: 'Daily Overview', permission: 'operations.daily.read' },
      { href: '/operations/appointments', label: 'Appointments', permission: 'operations.appointments.read' },
      { href: '/operations/backlog', label: 'Backlog', permission: 'operations.backlog.read' },
      { href: '/operations/channeling', label: 'Channeling', permission: 'operations.channeling.read' },
    ],
    actionPermissions: [],
  },
  {
    title: 'CRM',
    pages: [
      { href: '/crm/partners-hub', label: 'Partners Hub', permission: 'crm.partners.read' },
      { href: '/crm/pipeline', label: 'Pipeline', permission: 'crm.pipeline.read' },
      { href: '/crm/referral-performance', label: 'Referral Performance', permission: 'crm.referral_performance.read' },
    ],
    actionPermissions: [
      'crm.partners.write',
      'crm.contacts.read',
      'crm.contacts.write',
      'crm.pipeline.write',
      'crm.tasks.read',
      'crm.tasks.write',
      'crm.reports.read',
    ],
  },
  {
    title: 'Reports',
    pages: [
      { href: '/reports/om-commissions', label: 'OM Commissions', permission: 'reports.om_commissions.read' },
      { href: '/reports/partners-commissions', label: 'Partners Commissions', permission: 'reports.partners_commissions.read' },
      { href: '/reports/therapists-abr', label: 'Therapists ABR', permission: 'reports.therapists_abr.read' },
      { href: '/reports/pdf-export', label: 'PDF Export', permission: 'reports.pdf_export.read' },
    ],
    actionPermissions: [],
  },
  {
    title: 'HR',
    pages: [
      { href: '/hr/employees', label: 'Employee Information', permission: 'hr.employees.read' },
      { href: '/hr/abr', label: 'ABR Calculator', permission: 'hr.abr.read' },
      { href: '/hr/leave', label: 'Leave Management', permission: 'hr.leave.read' },
    ],
    actionPermissions: [
      'hr.employees.write',
      'documents.read',
      'documents.write',
    ],
  },
  {
    title: 'Admin',
    pages: [
      { href: '/admin/users', label: 'Users', permission: 'admin.users.read' },
      { href: '/admin/audit', label: 'Audit', permission: 'audit.logs.read' },
      { href: '/admin/import', label: 'Import', permission: 'admin.import.read' },
    ],
    actionPermissions: [
      'admin.users.write',
      'import.upload',
      'import.preview',
      'import.validate',
      'import.commit',
      'import.delete',
      'import.mapping.read',
      'import.mapping.write',
      'import.logs.read',
    ],
  },
  {
    title: 'Account',
    pages: [
      { href: '/account', label: 'My Account', permission: 'account.read' },
    ],
    actionPermissions: [],
  },
] as const;

export type DashboardModuleName = typeof DASHBOARD_ACCESS_MODULES[number]['title'];
export type DashboardPagePermission = typeof DASHBOARD_ACCESS_MODULES[number]['pages'][number]['permission'];

export const DASHBOARD_PAGE_PERMISSION_KEYS = DASHBOARD_ACCESS_MODULES.flatMap(module =>
  module.pages.map(page => page.permission)
);

export function getDashboardModulePermissionKeys(moduleName: DashboardModuleName) {
  const module = DASHBOARD_ACCESS_MODULES.find(item => item.title === moduleName);
  if (!module) return [];
  return [
    ...module.pages.map(page => page.permission),
    ...module.actionPermissions,
  ];
}

export function getDashboardPageByHref(href: string) {
  for (const module of DASHBOARD_ACCESS_MODULES) {
    const page = module.pages.find(item => item.href === href);
    if (page) {
      return { ...page, module: module.title };
    }
  }
  return null;
}
