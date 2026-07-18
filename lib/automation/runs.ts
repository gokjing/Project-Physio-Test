import { createAdminClient } from '../supabase/server';
import { ValidationError, NotFoundError } from '../api/errors';
import { getAutomationSettings } from './settings';

export function localDateParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

export async function getAutomationDue(locationId: string) {
  const supabase = createAdminClient() as any;
  const settings = await getAutomationSettings(locationId);
  const parts = localDateParts(new Date(), settings.timezone);
  const dueTime = String(settings.daily_run_time || '22:00').slice(0, 5);

  const { data: todayRuns, error } = await supabase
    .from('automation_runs')
    .select('id,status,run_date,created_at')
    .eq('location_id', locationId)
    .eq('run_date', parts.date)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const existingRun = (todayRuns || [])[0] || null;
  const alreadyStarted = Boolean(existingRun);
  const due = Boolean(settings.enabled) && parts.time >= dueTime && !alreadyStarted;

  return {
    due,
    local_date: parts.date,
    local_time: parts.time,
    due_time: dueTime,
    already_started: alreadyStarted,
    existing_run: existingRun,
    settings,
  };
}

export async function listAutomationRuns(locationId: string, page = 1, limit = 10, runDate?: string | null) {
  const supabase = createAdminClient() as any;
  const offset = (page - 1) * limit;
  let query = supabase
    .from('automation_runs')
    .select('*, automation_run_files(*)', { count: 'exact' })
    .eq('location_id', locationId)
    .order('created_at', { ascending: false });

  if (runDate) {
    query = query.eq('run_date', runDate);
  }

  const { data, count, error } = await query.range(offset, offset + limit - 1);

  if (error) throw error;
  return { data: data || [], count: count || 0, page, limit };
}

export async function getAutomationRun(runId: string) {
  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('automation_runs')
    .select('*, automation_run_files(*)')
    .eq('id', runId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new NotFoundError('Automation run not found.');
  return data;
}

export async function createAutomationRun(locationId: string, runDate: string, triggeredBy: string, force = false) {
  const supabase = createAdminClient() as any;
  const settings = await getAutomationSettings(locationId);

  if (!force) {
    const { data: existing, error: existingError } = await supabase
      .from('automation_runs')
      .select('id,status,run_date')
      .eq('location_id', locationId)
      .eq('run_date', runDate)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingError) throw existingError;
    if (existing) {
      throw new ValidationError(`Automation run already exists for ${runDate}.`, existing);
    }
  }

  const { data, error } = await supabase
    .from('automation_runs')
    .insert({
      location_id: locationId,
      settings_id: settings.id,
      run_date: runDate,
      status: 'pending',
      triggered_by: triggeredBy,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateAutomationRun(runId: string, payload: Record<string, any>) {
  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('automation_runs')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', runId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}
