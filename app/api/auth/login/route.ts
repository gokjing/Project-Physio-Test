import { NextRequest } from 'next/server';
import { signIn } from '../../../../lib/supabase/auth';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      throw new ValidationError('Email and password are required.');
    }

    const { data, error } = await signIn(email, password);

    if (isAuthServiceUnavailable(error)) {
      return authServiceUnavailable();
    }

    if (error || !data.session) {
      return err({
        statusCode: 400,
        message: error?.message || 'Invalid credentials.',
        code: 'INVALID_CREDENTIALS'
      });
    }

    return ok({
      user: data.user,
      session: data.session
    });
  } catch (error: any) {
    if (isAuthServiceUnavailable(error)) {
      return authServiceUnavailable();
    }

    return err(error);
  }
}

function authServiceUnavailable() {
  return err({
    statusCode: 503,
    message: 'The authentication service cannot be reached right now.',
    code: 'AUTH_SERVICE_UNAVAILABLE'
  });
}

function isAuthServiceUnavailable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || '');
  return message.toLowerCase().includes('fetch failed');
}
