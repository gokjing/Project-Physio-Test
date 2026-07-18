-- Repair import status after a post-commit validation reset the log to validated.

UPDATE import_logs
SET
    status = 'committed',
    error_summary = jsonb_build_object(
        'valid_count', row_count,
        'invalid_count', 0,
        'errors', '[]'::jsonb
    )
WHERE id = '306d0cce-6610-466a-9e53-f09c73092c35'
  AND status = 'validated'
  AND EXISTS (
      SELECT 1
      FROM invoice_items
      WHERE invoice_items.import_log_id = import_logs.id
  )
  AND NOT EXISTS (
      SELECT 1
      FROM staging_invoice_items
      WHERE staging_invoice_items.import_log_id = import_logs.id
  );
