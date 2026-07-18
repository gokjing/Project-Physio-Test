import { UserRole } from '../types/auth';

export const ROLES: Record<string, UserRole> = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  MANAGER: 'manager',
  STAFF: 'staff',
};

export const ALL_ROLES: UserRole[] = ['super_admin', 'admin', 'manager', 'staff'];
