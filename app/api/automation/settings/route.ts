import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { requireAuth } from '../../../../lib/supabase/permissions';
import { AutomationSettingsSchema } from '../../../../lib/validations/automation';
import {
  assertAutomationAdmin,
  getAutomationSettings,
  resolveAutomationLocation,
  saveAutomationSettings,
} from '../../../../lib/automation/settings';
import { ValidationError } from '../../../../lib/api/errors';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertAutomationAdmin(user);
    const locationId = await resolveAutomationLocation(user, request.nextUrl.searchParams.get('location_id'));
    const settings = await getAutomationSettings(locationId);
    return ok(settings);
  } catch (error: any) {
    console.error('API GET /api/automation/settings Error:', error);
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertAutomationAdmin(user);
    const body = await request.json();
    const parsed = AutomationSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid automation settings.', parsed.error.format());
    }

    const locationId = await resolveAutomationLocation(user, parsed.data.location_id || request.nextUrl.searchParams.get('location_id'));
    const settings = await saveAutomationSettings(locationId, parsed.data);
    return ok(settings);
  } catch (error: any) {
    console.error('API POST /api/automation/settings Error:', error);
    return err(error);
  }
}
