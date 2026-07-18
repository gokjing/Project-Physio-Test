import { AuthUser } from '../../types/auth';
import { createAdminClient } from '../supabase/server';
import { ForbiddenError, ValidationError } from '../api/errors';
import { AutomationSettingsInput } from '../validations/automation';
import { encryptSecret } from './crypto';

export const DEFAULT_AUTOMATION_FILES = [
  { file_key: 'patients', display_name: 'Patients', erp_export_label: 'Patients', import_type: 'patients', run_order: 1 },
  { file_key: 'appointments', display_name: 'Appointments', erp_export_label: 'Appointments', import_type: 'appointments', run_order: 2 },
  { file_key: 'invoices', display_name: 'Invoices', erp_export_label: 'Invoices', import_type: 'invoices', run_order: 3 },
  { file_key: 'invoice_items', display_name: 'Invoice Items', erp_export_label: 'Invoice Items', import_type: 'invoice_items', run_order: 4 },
] as const;

export async function resolveAutomationLocation(user: AuthUser, requestedLocationId?: string | null) {
  if (user.role !== 'super_admin') {
    if (!user.location_id) throw new ValidationError('Your user does not have a location assigned.');
    return user.location_id;
  }

  if (requestedLocationId) return requestedLocationId;
  if (user.location_id) return user.location_id;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('locations')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!data?.id) throw new ValidationError('No location is available for automation settings.');
  return data.id;
}

export async function ensureAutomationSettings(locationId: string) {
  const supabase = createAdminClient() as any;
  const { data: existing, error: existingError } = await supabase
    .from('automation_settings')
    .select('*')
    .eq('location_id', locationId)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing) {
    await ensureDefaultFiles(existing.id, locationId);
    return existing;
  }

  const { data: created, error: createError } = await supabase
    .from('automation_settings')
    .insert({ location_id: locationId })
    .select('*')
    .single();

  if (createError) throw createError;
  await ensureDefaultFiles(created.id, locationId);
  return created;
}

export async function getAutomationSettings(locationId: string, includeSecret = false) {
  const supabase = createAdminClient() as any;
  const settings = await ensureAutomationSettings(locationId);

  const [{ data: files, error: filesError }, { data: recipients, error: recipientsError }] = await Promise.all([
    supabase
      .from('automation_file_configs')
      .select('*')
      .eq('settings_id', settings.id)
      .order('run_order', { ascending: true }),
    supabase
      .from('automation_notification_recipients')
      .select('*')
      .eq('settings_id', settings.id)
      .order('email', { ascending: true }),
  ]);

  if (filesError) throw filesError;
  if (recipientsError) throw recipientsError;

  const safeSettings = {
    ...settings,
    erp_password_encrypted: undefined,
    has_erp_password: Boolean(settings.erp_password_encrypted),
    files: files || [],
    recipients: recipients || [],
  };

  if (includeSecret) {
    return {
      ...safeSettings,
      erp_password_encrypted: settings.erp_password_encrypted,
    };
  }

  return safeSettings;
}

export async function saveAutomationSettings(locationId: string, input: AutomationSettingsInput) {
  const supabase = createAdminClient() as any;
  const existing = await ensureAutomationSettings(locationId);

  const updatePayload: Record<string, any> = {
    enabled: input.enabled,
    daily_run_time: input.daily_run_time,
    timezone: input.timezone,
    erp_login_url: input.erp_login_url || null,
    erp_export_url: input.erp_export_url || null,
    erp_username: input.erp_username || null,
    send_success_email: input.send_success_email,
    send_failure_email: input.send_failure_email,
    email_subject_prefix: input.email_subject_prefix,
    updated_at: new Date().toISOString(),
  };

  if (input.erp_password) {
    updatePayload.erp_password_encrypted = encryptSecret(input.erp_password);
  }

  const { error: settingsError } = await supabase
    .from('automation_settings')
    .update(updatePayload)
    .eq('id', existing.id);

  if (settingsError) throw settingsError;

  for (const file of input.files) {
    const { error } = await supabase
      .from('automation_file_configs')
      .upsert({
        settings_id: existing.id,
        location_id: locationId,
        file_key: file.file_key,
        display_name: file.display_name,
        erp_export_label: file.erp_export_label,
        import_type: file.import_type,
        run_order: file.run_order,
        required: file.required,
        enabled: file.enabled,
        min_row_count: file.min_row_count,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'settings_id,file_key' });
    if (error) throw error;
  }

  const { error: deleteRecipientsError } = await supabase
    .from('automation_notification_recipients')
    .delete()
    .eq('settings_id', existing.id);
  if (deleteRecipientsError) throw deleteRecipientsError;

  if (input.recipients.length) {
    const { error: recipientError } = await supabase
      .from('automation_notification_recipients')
      .insert(input.recipients.map(recipient => ({
        settings_id: existing.id,
        location_id: locationId,
        email: recipient.email,
        active: recipient.active,
      })));
    if (recipientError) throw recipientError;
  }

  return getAutomationSettings(locationId);
}

export function assertAutomationAdmin(user: AuthUser) {
  if (user.role !== 'super_admin') {
    throw new ForbiddenError('Only super admins can manage ERP automation settings.');
  }
}

async function ensureDefaultFiles(settingsId: string, locationId: string) {
  const supabase = createAdminClient() as any;
  for (const file of DEFAULT_AUTOMATION_FILES) {
    const { error } = await supabase
      .from('automation_file_configs')
      .upsert({
        settings_id: settingsId,
        location_id: locationId,
        ...file,
        required: true,
        enabled: true,
        min_row_count: 1,
      }, { onConflict: 'settings_id,file_key' });
    if (error) throw error;
  }
}
