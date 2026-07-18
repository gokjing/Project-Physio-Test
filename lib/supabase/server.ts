import { createServerClient } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';

// Client for standard authenticated operations (follows RLS)
export function createClient() {
  if (getMockUserId()) {
    return createAdminClient();
  }

  try {
    const cookieStore = cookies();

    // In local development/preview, if the user doesn't have an auth cookie,
    // we bypass RLS by falling back to the admin client.
    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.ALLOW_UI_PREVIEW_WITHOUT_LOGIN === 'true'
    ) {
      const hasSbCookie = cookieStore.getAll().some(c => c.name.startsWith('sb-'));
      if (!hasSbCookie) {
        return createAdminClient();
      }
    }

    return createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {
              // The `setAll` method was called from a Server Component.
              // This can be ignored if you have middleware refreshing sessions.
            }
          },
        },
      }
    );
  } catch (err) {
    // Fallback to admin client if cookies() throws (e.g. inside unstable_cache)
    return createAdminClient();
  }
}

// Admin client that uses the service_role key to bypass RLS
// Used only in secure, server-only API endpoints (e.g., validation, import committing, audit logging)
export function createAdminClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll() {
          return [];
        },
        setAll() {}
      }
    }
  );
}

export function getMockUserId() {
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.ALLOW_TEST_AUTH_HEADERS !== 'true'
  ) {
    return null;
  }

  try {
    return headers().get('x-mock-user-id');
  } catch {
    return null;
  }
}
