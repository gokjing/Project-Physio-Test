import {
  DASHBOARD_ACCESS_MODULES,
  DASHBOARD_PAGE_PERMISSION_KEYS,
  DashboardModuleName,
  getDashboardModulePermissionKeys,
} from './dashboard-access';
import { UserRole } from '../types/auth';

const PAGE_PERMISSION_CATALOG = DASHBOARD_ACCESS_MODULES.flatMap(module =>
  module.pages.map(page => ({
    key: page.permission,
    label: page.label,
    group: module.title,
    kind: 'page',
  }))
);

const ACTION_PERMISSION_CATALOG = [
  { key: 'crm.partners.write', label: 'Create and edit partners', group: 'CRM', kind: 'action' },
  { key: 'crm.contacts.read', label: 'View contacts', group: 'CRM', kind: 'action' },
  { key: 'crm.contacts.write', label: 'Create and edit contacts', group: 'CRM', kind: 'action' },
  { key: 'crm.pipeline.write', label: 'Create and edit pipeline', group: 'CRM', kind: 'action' },
  { key: 'crm.tasks.read', label: 'View tasks', group: 'CRM', kind: 'action' },
  { key: 'crm.tasks.write', label: 'Create and edit tasks', group: 'CRM', kind: 'action' },
  { key: 'crm.reports.read', label: 'View CRM report data', group: 'CRM', kind: 'action' },
  { key: 'hr.employees.write', label: 'Create and edit employee information', group: 'HR', kind: 'action' },
  { key: 'documents.read', label: 'View employee documents', group: 'HR', kind: 'action' },
  { key: 'documents.write', label: 'Upload and manage employee documents', group: 'HR', kind: 'action' },
  { key: 'admin.users.write', label: 'Create and edit user accounts', group: 'Admin', kind: 'action' },
  { key: 'import.upload', label: 'Upload ERP files', group: 'Admin', kind: 'action' },
  { key: 'import.preview', label: 'Preview ERP imports', group: 'Admin', kind: 'action' },
  { key: 'import.validate', label: 'Validate ERP imports', group: 'Admin', kind: 'action' },
  { key: 'import.commit', label: 'Commit ERP imports', group: 'Admin', kind: 'action' },
  { key: 'import.delete', label: 'Delete ERP imports', group: 'Admin', kind: 'action' },
  { key: 'import.mapping.read', label: 'View ERP mappings', group: 'Admin', kind: 'action' },
  { key: 'import.mapping.write', label: 'Create ERP mappings', group: 'Admin', kind: 'action' },
  { key: 'import.logs.read', label: 'View import logs', group: 'Admin', kind: 'action' },
] as const;

const LEGACY_PERMISSION_CATALOG = [
  { key: 'clinics.read', label: 'Legacy clinic access', group: 'Legacy', kind: 'legacy', visible: false },
  { key: 'reports.read', label: 'Legacy reports access', group: 'Legacy', kind: 'legacy', visible: false },
  { key: 'crm.calendar.read', label: 'Legacy CRM calendar read', group: 'Legacy', kind: 'legacy', visible: false },
  { key: 'crm.calendar.write', label: 'Legacy CRM calendar write', group: 'Legacy', kind: 'legacy', visible: false },
  { key: 'crm.scrumboard.read', label: 'Legacy CRM scrumboard read', group: 'Legacy', kind: 'legacy', visible: false },
  { key: 'crm.scrumboard.write', label: 'Legacy CRM scrumboard write', group: 'Legacy', kind: 'legacy', visible: false },
] as const;

export const FUNCTION_PERMISSIONS = [
  ...PAGE_PERMISSION_CATALOG,
  ...ACTION_PERMISSION_CATALOG,
  ...LEGACY_PERMISSION_CATALOG,
] as const;

export type FunctionPermission = typeof FUNCTION_PERMISSIONS[number]['key'];

export const FUNCTION_PERMISSION_KEYS = FUNCTION_PERMISSIONS.map(permission => permission.key) as FunctionPermission[];
export const ASSIGNABLE_FUNCTION_PERMISSIONS = FUNCTION_PERMISSIONS.filter(permission =>
  !('visible' in permission) || permission.visible !== false
);
export const PAGE_FUNCTION_PERMISSION_KEYS = DASHBOARD_PAGE_PERMISSION_KEYS as FunctionPermission[];

function modulePermissions(moduleName: DashboardModuleName): FunctionPermission[] {
  return getDashboardModulePermissionKeys(moduleName) as FunctionPermission[];
}

const PERFORMANCE_PERMISSIONS = modulePermissions('Performance');
const OPERATIONS_PERMISSIONS = modulePermissions('Operations');
const CRM_PERMISSIONS = modulePermissions('CRM');
const REPORT_PERMISSIONS = modulePermissions('Reports');
const HR_PERMISSIONS = modulePermissions('HR');
const ADMIN_PERMISSIONS = modulePermissions('Admin');
const ACCOUNT_PERMISSIONS = modulePermissions('Account');

export function defaultPermissionsForRole(role: UserRole): FunctionPermission[] {
  if (role === 'super_admin' || role === 'admin') {
    return ASSIGNABLE_FUNCTION_PERMISSIONS.map(permission => permission.key) as FunctionPermission[];
  }

  if (role === 'manager') {
    return [
      ...PERFORMANCE_PERMISSIONS,
      ...OPERATIONS_PERMISSIONS,
      ...CRM_PERMISSIONS,
      ...REPORT_PERMISSIONS,
      ...HR_PERMISSIONS,
      ...ADMIN_PERMISSIONS.filter(permission => permission.startsWith('import.') || permission === 'admin.import.read'),
      ...ACCOUNT_PERMISSIONS,
    ];
  }

  return [
    ...PERFORMANCE_PERMISSIONS,
    ...CRM_PERMISSIONS,
    ...REPORT_PERMISSIONS,
    ...ACCOUNT_PERMISSIONS,
  ];
}

export function isFunctionPermission(value: string): value is FunctionPermission {
  return FUNCTION_PERMISSION_KEYS.includes(value as FunctionPermission);
}
