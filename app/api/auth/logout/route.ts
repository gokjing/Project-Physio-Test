import { ok, err } from '../../../../lib/api/response';
import { signOut } from '../../../../lib/supabase/auth';

export async function POST() {
  try {
    const { error } = await signOut();
    if (error) {
      return err({
        statusCode: 400,
        message: error.message,
        code: 'LOGOUT_FAILED'
      });
    }
    return ok({ message: 'Logged out successfully.' });
  } catch (error: any) {
    return err(error);
  }
}
