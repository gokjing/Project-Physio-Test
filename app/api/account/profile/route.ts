import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { requireAuth } from '../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../lib/supabase/server';
import { UpdateAccountProfileSchema } from '../../../../lib/validations/account';

export async function GET() {
  try {
    const user = await requireAuth();
    const supabase = createAdminClient();
    const { data: location } = await supabase
      .from('locations')
      .select('name')
      .eq('id', user.location_id)
      .maybeSingle();

    return ok({
      avatar_url: user.avatar_url || null,
      email: user.email,
      full_name: user.full_name,
      location_id: user.location_id,
      location_name: location?.name || null,
      role: user.role,
    });
  } catch (error: any) {
    return err(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const parsed = UpdateAccountProfileSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Invalid account profile payload.', parsed.error.flatten());
    }

    const supabase = createAdminClient();
    const avatarUrl = parsed.data.avatar_url || null;
    const { data, error } = await supabase
      .from('user_profiles')
      .update({
        avatar_url: avatarUrl,
        full_name: parsed.data.full_name,
      })
      .eq('id', user.id)
      .select('avatar_url,full_name')
      .single();

    if (error) {
      throw error;
    }

    await supabase.auth.admin.updateUserById(user.id, {
      user_metadata: { full_name: parsed.data.full_name },
    }).catch(() => null);

    return ok(data);
  } catch (error: any) {
    return err(error);
  }
}
