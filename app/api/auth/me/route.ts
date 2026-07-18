import { getCurrentUser } from '../../../../lib/supabase/auth';
import { ok, err } from '../../../../lib/api/response';
import { UnauthorizedError } from '../../../../lib/api/errors';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      throw new UnauthorizedError();
    }
    return ok({ user });
  } catch (error: any) {
    return err(error);
  }
}
