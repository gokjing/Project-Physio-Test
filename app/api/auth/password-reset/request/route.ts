import { NextRequest } from 'next/server';
import { err, ok } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';
import { requestPasswordReset } from '../../../../../lib/supabase/auth';
import { PasswordResetRequestSchema } from '../../../../../lib/validations/auth';

const neutralMessage = 'If this email exists, a password reset link has been sent.';

export async function POST(request: NextRequest) {
  try {
    const parsed = PasswordResetRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Invalid password reset payload.', parsed.error.flatten());
    }

    const redirectTo = `${request.nextUrl.origin}/auth/callback?next=/reset-password`;
    await requestPasswordReset(parsed.data.email, redirectTo).catch(() => null);
    return ok({ message: neutralMessage });
  } catch (error: any) {
    return err(error);
  }
}
