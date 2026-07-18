import { NextRequest } from 'next/server';
import { err, ok } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';
import { updatePassword } from '../../../../../lib/supabase/auth';
import { requireAuth } from '../../../../../lib/supabase/permissions';
import { PasswordResetConfirmSchema } from '../../../../../lib/validations/auth';

export async function POST(request: NextRequest) {
  try {
    await requireAuth();

    const parsed = PasswordResetConfirmSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Invalid password payload.', parsed.error.flatten());
    }

    const { error } = await updatePassword(parsed.data.password);
    if (error) {
      throw new ValidationError(error.message);
    }

    return ok({ message: 'Password updated.' });
  } catch (error: any) {
    return err(error);
  }
}
