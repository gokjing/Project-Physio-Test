import { createClient, createAdminClient, getMockUserId } from './server';
import { AuthUser } from '../../types/auth';
import { getUserPermissions } from '../admin/users';

export async function getCurrentUser(): Promise<AuthUser | null> {
  // 1. Try mock user first
  try {
    const mockUserId = getMockUserId();
    if (mockUserId) {
      const adminClient = createAdminClient();
      const { data: profile, error: profileError } = await adminClient
        .from('user_profiles')
        .select('*')
        .eq('id', mockUserId)
        .single();

      if (profile && !profileError) {
        let email = 'mock@example.com';
        try {
          const { data: userData } = await adminClient.auth.admin.getUserById(mockUserId);
          if (userData?.user?.email) email = userData.user.email;
        } catch {
          // ignore auth failure
        }
        return await toAuthUser(profile, email);
      }
    }
  } catch {
    // ignore profile fetching failure, let it fall through to cookie/preview flow
  }

  // 2. Standard authenticated cookie-based flow.
  let user = null;
  try {
    const supabase = createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) {
      user = data.user;
    }
  } catch {
    // Supabase Auth unreachable (fetch failed)
  }

  if (!user) {
    return getLocalPreviewUser();
  }

  // 3. Retrieve user profile
  try {
    const adminClient = createAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from('user_profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return getLocalPreviewUser();
    }

    return await toAuthUser(profile, user.email!);
  } catch {
    return getLocalPreviewUser();
  }
}

export async function signIn(email: string, password: string) {
  const supabase = createClient();
  return await supabase.auth.signInWithPassword({ email, password });
}

export async function signOut() {
  const supabase = createClient();
  return await supabase.auth.signOut();
}

export async function requestPasswordReset(email: string, redirectTo: string) {
  const supabase = createClient();
  return await supabase.auth.resetPasswordForEmail(email, { redirectTo });
}

export async function exchangeCodeForSession(code: string) {
  const supabase = createClient();
  return await supabase.auth.exchangeCodeForSession(code);
}

export async function updatePassword(password: string) {
  const supabase = createClient();
  return await supabase.auth.updateUser({ password });
}

export async function changePassword(email: string, currentPassword: string, newPassword: string) {
  const supabase = createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  });

  if (signInError) {
    return { data: null, error: signInError };
  }

  return await supabase.auth.updateUser({ password: newPassword });
}

async function getLocalPreviewUser(): Promise<AuthUser | null> {
  if (
    process.env.NODE_ENV === 'production'
    || process.env.ALLOW_UI_PREVIEW_WITHOUT_LOGIN !== 'true'
  ) {
    return null;
  }

  const defaultMockUser: AuthUser = {
    id: 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9',
    email: 'preview@primemotion.local',
    role: 'super_admin',
    location_id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    full_name: 'Local Preview',
    avatar_url: null,
    permissions: [],
  };

  try {
    const adminClient = createAdminClient();
    const { data: profile, error } = await adminClient
      .from('user_profiles')
      .select('*')
      .eq('role', 'super_admin')
      .limit(1)
      .maybeSingle();

    if (error || !profile) {
      return defaultMockUser;
    }

    let email = 'preview@primemotion.local';
    try {
      const { data: userData } = await adminClient.auth.admin.getUserById(profile.id);
      if (userData?.user?.email) email = userData.user.email;
    } catch {
      // ignore
    }

    return await toAuthUser(profile, email);
  } catch (err) {
    // If Supabase is completely down or fetch fails, return static mock user
    return defaultMockUser;
  }
}

async function toAuthUser(profile: any, email: string): Promise<AuthUser> {
  let permissions: any[] = [];
  try {
    permissions = await getUserPermissions(profile.id);
  } catch {
    // ignore permission fetching error
  }
  return {
    id: profile.id,
    email,
    role: profile.role,
    location_id: profile.location_id,
    full_name: profile.full_name,
    avatar_url: profile.avatar_url,
    permissions,
  };
}
