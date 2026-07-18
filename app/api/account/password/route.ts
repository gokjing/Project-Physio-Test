import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { changePassword } from '../../../../lib/supabase/auth';
import { requireAuth } from '../../../../lib/supabase/permissions';
import { ChangeAccountPasswordSchema } from '../../../../lib/validations/account';

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const parsed = ChangeAccountPasswordSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Invalid password payload.', parsed.error.flatten());
    }

    const { error } = await changePassword(
      user.email,
      parsed.data.current_password,
      parsed.data.new_password
    );

    if (error) {
      throw new ValidationError(error.message);
    }

    return ok({ message: 'Password updated.' });
  } catch (error: any) {
    return err(error);
  }
}
