import { createAdminClient } from '../supabase/server';

type ImportLogForDelete = {
  detected_type: string;
  file_name: string;
  id: string;
  location_id: string;
};

function storagePathFromFileName(importLog: ImportLogForDelete) {
  const extension = importLog.file_name.split('.').pop()?.trim();
  if (!extension || extension === importLog.file_name) return null;
  return `${importLog.location_id}/${importLog.id}.${extension}`;
}

export async function deleteImportSession(importLog: ImportLogForDelete) {
  const supabase = createAdminClient();
  const bucket = supabase.storage.from('erp-imports');
  const storagePaths = new Set<string>();
  const expectedPath = storagePathFromFileName(importLog);

  if (expectedPath) {
    storagePaths.add(expectedPath);
  }

  const { data: storedFiles, error: listError } = await bucket.list(importLog.location_id, {
    limit: 100,
    search: importLog.id,
  });

  if (listError) {
    throw new Error(`Failed to inspect uploaded import files: ${listError.message}`);
  }

  for (const file of storedFiles || []) {
    if (file.name === importLog.id || file.name.startsWith(`${importLog.id}.`)) {
      storagePaths.add(`${importLog.location_id}/${file.name}`);
    }
  }

  if (storagePaths.size > 0) {
    const { error: removeError } = await bucket.remove([...storagePaths]);
    if (removeError) {
      throw new Error(`Failed to delete uploaded import file: ${removeError.message}`);
    }
  }

  const { error: deleteError } = await supabase
    .from('import_logs')
    .delete()
    .eq('id', importLog.id);

  if (deleteError) {
    throw new Error(`Failed to delete import history: ${deleteError.message}`);
  }

  return {
    deleted_storage_files: storagePaths.size,
    import_log_id: importLog.id,
  };
}
