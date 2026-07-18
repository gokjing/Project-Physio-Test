export type UserRole = 'super_admin' | 'admin' | 'manager' | 'staff';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  location_id: string;
  full_name: string;
  avatar_url?: string | null;
  permissions?: string[];
}
