import { createAdminClient } from '../supabase/server';
import { NotFoundError, ValidationError } from '../api/errors';
import { uploadImportFile } from '../import/upload';
import { parseFile } from '../import/parser';
import { validateImportSession } from '../import/validate';
import { getUnresolvedMappings } from '../import/mapping';
import { commitImportSession } from '../import/commit';
import { buildAutomationSnapshot, sendAutomationEmail } from './notify';
import { getAutomationRun, updateAutomationRun } from './runs';

const COMMIT_ORDER = ['patients', 'appointments', 'invoices', 'invoice_items'];

export async function uploadAutomationFile(runId: string, fileKey: string, fileName: string, buffer: Buffer, downloadedAt?: string | null) {
  const supabase = createAdminClient() as any;
  const run = await getAutomationRun(runId);

  const { data: config, error: configError } = await supabase
    .from('automation_file_configs')
    .select('*')
    .eq('settings_id', run.settings_id)
    .eq('file_key', fileKey)
    .maybeSingle();

  if (configError) throw configError;
  if (!config) throw new ValidationError(`File key "${fileKey}" is not configured for this automation run.`);
  if (!config.enabled) throw new ValidationError(`File key "${fileKey}" is disabled.`);

  const originalFileName = originalNameOnly(fileName);
  const extension = originalFileName.split('.').pop() || 'csv';
  const archivePath = `automated/${run.location_id}/${run.run_date}/${originalFileName}`;

  const { error: storageError } = await supabase.storage
    .from('erp-imports')
    .upload(archivePath, buffer, {
      contentType: extension === 'csv' ? 'text/csv' : 'application/octet-stream',
      upsert: true,
    });

  if (storageError) throw new Error(`Failed to archive automation file: ${storageError.message}`);

  const parsed = parseFile(buffer, originalFileName);
  if (parsed.rows.length === 0) {
    const runFile = await upsertRunFile(run.id, run.location_id, {
      file_config_id: config.id,
      file_key: fileKey,
      import_type: config.import_type,
      original_file_name: originalFileName,
      storage_path: archivePath,
      import_log_id: null,
      status: 'no_data_review',
      row_count: 0,
      downloaded_at: downloadedAt || null,
      uploaded_at: new Date().toISOString(),
      validation_summary: null,
      unresolved_mappings: null,
      error_summary: {
        message: 'The MedicalMet export was downloaded but contains no rows. Super admin review is required before continuing.',
      },
    });

    await updateAutomationRun(run.id, {
      status: 'blocked',
      error_summary: {
        blockers: [{
          file_key: fileKey,
          original_file_name: originalFileName,
          message: 'No rows found in downloaded export. Super admin review required.',
        }],
      },
    });

    return runFile;
  }

  let importResult;
  try {
    importResult = await uploadImportFile(run.location_id, null, originalFileName, buffer, config.import_type);
  } catch (error: any) {
    await upsertRunFile(run.id, run.location_id, {
      file_config_id: config.id,
      file_key: fileKey,
      import_type: config.import_type,
      original_file_name: originalFileName,
      storage_path: archivePath,
      status: 'failed',
      downloaded_at: downloadedAt || null,
      uploaded_at: new Date().toISOString(),
      error_summary: { message: error?.message || 'Upload failed.' },
    });
    throw error;
  }

  const belowMinimum = importResult.row_count < Number(config.min_row_count || 0);
  const status = belowMinimum ? 'blocked' : 'uploaded';

  const runFile = await upsertRunFile(run.id, run.location_id, {
    file_config_id: config.id,
    file_key: fileKey,
    import_type: config.import_type,
    original_file_name: originalFileName,
    storage_path: archivePath,
    import_log_id: importResult.import_log_id,
    status,
    row_count: importResult.row_count,
    downloaded_at: downloadedAt || null,
    uploaded_at: new Date().toISOString(),
    validation_summary: null,
    unresolved_mappings: null,
    error_summary: belowMinimum ? { message: `Row count is below minimum ${config.min_row_count}.` } : null,
  });

  await updateAutomationRun(run.id, { status: status === 'blocked' ? 'blocked' : 'uploaded' });
  return runFile;
}

export async function processAutomationRun(runId: string) {
  const supabase = createAdminClient() as any;
  let run = await getAutomationRun(runId);
  await updateAutomationRun(run.id, { status: 'processing' });

  const { data: configs, error: configsError } = await supabase
    .from('automation_file_configs')
    .select('*')
    .eq('settings_id', run.settings_id)
    .eq('enabled', true)
    .order('run_order', { ascending: true });

  if (configsError) throw configsError;

  const requiredConfigs = (configs || []).filter((config: any) => config.required);
  let runFiles = run.automation_run_files || [];
  const blockers: any[] = [];

  for (const config of requiredConfigs) {
    const file = runFiles.find((candidate: any) => candidate.file_key === config.file_key);
    if (!file) {
      blockers.push({ file_key: config.file_key, message: 'Required file has not been uploaded.' });
      continue;
    }
    if (file.status === 'failed' || file.status === 'blocked' || file.status === 'no_data_review') {
      blockers.push({ file_key: config.file_key, status: file.status, message: 'Required file is blocked, failed, or awaiting no-data approval.' });
    }
    if (file.status !== 'no_data_approved' && (file.row_count || 0) < Number(config.min_row_count || 0)) {
      blockers.push({ file_key: config.file_key, message: `Row count is below minimum ${config.min_row_count}.` });
    }
  }

  if (blockers.length) {
    const snapshot = await buildAutomationSnapshot(run.location_id, run.run_date);
    const updated = await updateAutomationRun(run.id, {
      status: 'blocked',
      finished_at: new Date().toISOString(),
      error_summary: { blockers },
      snapshot,
    });
    const notification = await tryNotify(run.id);
    await updateAutomationRun(run.id, { notification_summary: notification });
    return updated;
  }

  try {
    run = await getAutomationRun(run.id);
    runFiles = run.automation_run_files || [];
    const orderedFiles = [...runFiles].sort((a: any, b: any) => COMMIT_ORDER.indexOf(a.file_key) - COMMIT_ORDER.indexOf(b.file_key));
    for (const file of orderedFiles) {
      if (file.status === 'no_data_approved') continue;
      if (!file.import_log_id || file.status === 'committed') continue;

      const validation = await validateImportSession(file.import_log_id);
      const unresolved = await getUnresolvedMappings(run.location_id, file.import_log_id);
      const unresolvedCount = Object.values(unresolved.unresolved).reduce((total, values) => total + ((values as string[] | undefined)?.length || 0), 0);

      if (validation.invalid_count > 0 || unresolvedCount > 0) {
        await supabase
          .from('automation_run_files')
          .update({
            status: 'blocked',
            validation_summary: validation,
            unresolved_mappings: unresolved.unresolved,
            error_summary: { message: 'Validation or mapping checks blocked this file.' },
            updated_at: new Date().toISOString(),
          })
          .eq('id', file.id);

        const snapshot = await buildAutomationSnapshot(run.location_id, run.run_date);
        const updated = await updateAutomationRun(run.id, {
          status: 'blocked',
          finished_at: new Date().toISOString(),
          error_summary: {
            blockers: [{
              file_key: file.file_key,
              validation,
              unresolved_mappings: unresolved.unresolved,
            }],
          },
          snapshot,
        });
        const notification = await tryNotify(run.id);
        await updateAutomationRun(run.id, { notification_summary: notification });
        return updated;
      }

      await commitImportSession(file.import_log_id);
      await supabase
        .from('automation_run_files')
        .update({
          status: 'committed',
          processed_at: new Date().toISOString(),
          validation_summary: validation,
          unresolved_mappings: unresolved.unresolved,
          updated_at: new Date().toISOString(),
        })
        .eq('id', file.id);
    }

    const snapshot = await buildAutomationSnapshot(run.location_id, run.run_date);
    const updated = await updateAutomationRun(run.id, {
      status: 'completed',
      finished_at: new Date().toISOString(),
      snapshot,
    });
    const notification = await tryNotify(run.id);
    await updateAutomationRun(run.id, { notification_summary: notification });
    return updated;
  } catch (error: any) {
    const snapshot = await buildAutomationSnapshot(run.location_id, run.run_date);
    const updated = await updateAutomationRun(run.id, {
      status: 'failed',
      finished_at: new Date().toISOString(),
      error_summary: { message: error?.message || 'Automation processing failed.' },
      snapshot,
    });
    const notification = await tryNotify(run.id);
    await updateAutomationRun(run.id, { notification_summary: notification });
    return updated;
  }
}

export async function approveNoDataFiles(runId: string) {
  const supabase = createAdminClient() as any;
  const run = await getAutomationRun(runId);
  const noDataFiles = (run.automation_run_files || []).filter((file: any) => file.status === 'no_data_review');

  if (!noDataFiles.length) {
    throw new ValidationError('This automation run has no files awaiting no-data approval.');
  }

  for (const file of noDataFiles) {
    const { error } = await supabase
      .from('automation_run_files')
      .update({
        status: 'no_data_approved',
        error_summary: {
          ...(file.error_summary || {}),
          approved_message: 'No-data export approved by super admin.',
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', file.id);

    if (error) throw error;
  }

  await updateAutomationRun(run.id, {
    status: 'uploaded',
    error_summary: null,
    finished_at: null,
  });

  return getAutomationRun(run.id);
}

async function upsertRunFile(runId: string, locationId: string, payload: Record<string, any>) {
  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('automation_run_files')
    .upsert({
      run_id: runId,
      location_id: locationId,
      ...payload,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'run_id,file_key' })
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new NotFoundError('Automation run file could not be saved.');
  return data;
}

async function tryNotify(runId: string) {
  try {
    return await sendAutomationEmail(runId);
  } catch (error: any) {
    return { skipped: false, error: error?.message || 'Notification failed.' };
  }
}

function originalNameOnly(fileName: string) {
  return fileName.split(/[\\/]/).pop() || fileName;
}
