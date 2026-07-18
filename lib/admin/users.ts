import {
  ASSIGNABLE_FUNCTION_PERMISSIONS,
  defaultPermissionsForRole,
  FunctionPermission,
} from '../../constants/function-permissions';
import { AuthUser, UserRole } from '../../types/auth';
import { ForbiddenError, NotFoundError, ValidationError } from '../api/errors';
import { createAdminClient } from '../supabase/server';

interface ManagedUserInput {
  email: string;
  password?: string;
  full_name: string;
  role: UserRole;
  location_id?: string;
  permissions?: FunctionPermission[];
  email_confirm: boolean;
  invite_redirect_to?: string;
  send_invite?: boolean;
}

function assertAdminLocation(actor: AuthUser, locationId?: string | null) {
  if (actor.role === 'super_admin') {
    return locationId || actor.location_id;
  }

  if (locationId && locationId !== actor.location_id) {
    throw new ForbiddenError('Admins can only manage users in their location.');
  }

  return actor.location_id;
}

function assertCreatableRole(actor: AuthUser, role: UserRole) {
  if (actor.role === 'super_admin') {
    return;
  }

  if (role === 'super_admin') {
    throw new ForbiddenError('Only super admins can create super admin accounts.');
  }
}

function assertCanSetPermissions(actor: AuthUser) {
  if (actor.role !== 'super_admin') {
    throw new ForbiddenError('Only super admins can set user permissions.');
  }
}

async function getManagedProfile(actor: AuthUser, userId: string) {
  const supabase = createAdminClient();
  const { data: profile, error } = await supabase
    .from('user_profiles')
    .select('id,location_id,full_name,role,avatar_url,created_at')
    .eq('id', userId)
    .single();

  if (error || !profile) {
    throw new NotFoundError('User profile not found.');
  }

  assertAdminLocation(actor, profile.location_id);
  return profile;
}

export async function listManagedUsers(
  actor: AuthUser,
  filters: { locationId?: string; page: number; limit: number }
) {
  const supabase = createAdminClient();
  const locationId = assertAdminLocation(actor, filters.locationId);
  const offset = (filters.page - 1) * filters.limit;

  let profilesQuery = supabase
    .from('user_profiles')
    .select('id,location_id,full_name,role,email,avatar_url,created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + filters.limit - 1);

  if (actor.role !== 'super_admin' || filters.locationId) {
    profilesQuery = profilesQuery.eq('location_id', locationId);
  }

  const { data: profiles, count, error } = await profilesQuery;
  if (error) throw error;

  const permissions = await getPermissionMap((profiles || []).map(profile => profile.id));
  const users = await Promise.all((profiles || []).map(async profile => {
    // Check if email is already in profile, otherwise fall back to auth.admin (e.g. for legacy or robustness)
    let email = profile.email;
    if (!email) {
      try {
        const { data } = await supabase.auth.admin.getUserById(profile.id);
        email = data.user?.email || null;
      } catch {
        email = null;
      }
    }
    return {
      ...profile,
      email,
      permissions: permissions.get(profile.id) || [],
    };
  }));

  return { users, total: count || 0 };
}

export async function createManagedUser(actor: AuthUser, input: ManagedUserInput) {
  if (actor.role !== 'super_admin') {
    throw new ForbiddenError('Only super admins can create users.');
  }
  assertCreatableRole(actor, input.role);
  if (input.permissions?.length) { // We can simplify since actor is guaranteed to be super_admin here
    // Let's keep the logic or keep the original check, but we know actor is super_admin.
  }

  const locationId = assertAdminLocation(actor, input.location_id);
  if (!locationId) {
    throw new ValidationError('location_id is required to create this account.');
  }

  const supabase = createAdminClient();
  const { data: created, error: authError } = input.send_invite
    ? await supabase.auth.admin.inviteUserByEmail(input.email, {
        data: { full_name: input.full_name },
        redirectTo: input.invite_redirect_to,
      })
    : await supabase.auth.admin.createUser({
        email: input.email,
        password: input.password,
        email_confirm: input.email_confirm,
        user_metadata: { full_name: input.full_name },
      });

  if (authError || !created.user) {
    throw authError || new ValidationError('Account could not be created.');
  }

  try {
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .insert({
        id: created.user.id,
        location_id: locationId,
        full_name: input.full_name,
        role: input.role,
        email: created.user.email || input.email,
      })
      .select('id,location_id,full_name,role,email,avatar_url,created_at')
      .single();

    if (profileError || !profile) {
      throw profileError || new ValidationError('User profile could not be created.');
    }

    const permissions = input.permissions || defaultPermissionsForRole(input.role);
    await writeUserPermissions(actor, profile.id, permissions);

    return {
      ...profile,
      email: created.user.email || input.email,
      permissions,
    };
  } catch (error) {
    await supabase.auth.admin.deleteUser(created.user.id);
    throw error;
  }
}

export async function deleteManagedUser(actor: AuthUser, userId: string) {
  if (actor.id === userId) {
    throw new ValidationError('You cannot delete your own account.');
  }

  const profile = await getManagedProfile(actor, userId);
  if (profile.role === 'super_admin') {
    throw new ForbiddenError('Super admin accounts cannot be deleted.');
  }

  const supabase = createAdminClient();
  const { error } = await supabase.auth.admin.deleteUser(userId);
  if (error) throw error;
}


export async function replaceUserPermissions(
  actor: AuthUser,
  userId: string,
  permissions: FunctionPermission[]
) {
  assertCanSetPermissions(actor);
  return writeUserPermissions(actor, userId, permissions);
}

async function writeUserPermissions(
  actor: AuthUser,
  userId: string,
  permissions: FunctionPermission[]
) {
  const supabase = createAdminClient();
  const profile = await getManagedProfile(actor, userId);

  const { error: deleteError } = await supabase
    .from('user_function_permissions')
    .delete()
    .eq('user_id', userId);
  if (deleteError) throw deleteError;

  if (permissions.length) {
    const rows = permissions.map(permission => ({
      user_id: userId,
      permission_key: permission,
      granted_by: actor.id,
    }));
    const { error: insertError } = await supabase.from('user_function_permissions').insert(rows);
    if (insertError) throw insertError;
  }

  return {
    ...profile,
    permissions,
  };
}

export async function getUserPermissions(userId: string): Promise<FunctionPermission[]> {
  const permissions = await getPermissionMap([userId]);
  return permissions.get(userId) || [];
}

export function getPermissionCatalog() {
  return ASSIGNABLE_FUNCTION_PERMISSIONS;
}

async function getPermissionMap(userIds: string[]) {
  const result = new Map<string, FunctionPermission[]>();
  if (!userIds.length) {
    return result;
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('user_function_permissions')
    .select('user_id,permission_key')
    .in('user_id', userIds);
  if (error) throw error;

  for (const row of data || []) {
    const permissions = result.get(row.user_id) || [];
    permissions.push(row.permission_key as FunctionPermission);
    result.set(row.user_id, permissions);
  }

  return result;
}
