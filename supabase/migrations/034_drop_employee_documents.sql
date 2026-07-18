-- 034_drop_employee_documents.sql
-- Drop unused employee document tables, types, and buckets as they are not needed in the dashboard.

-- Drop employee documents tables
DROP TABLE IF EXISTS employee_document_versions CASCADE;
DROP TABLE IF EXISTS employee_documents CASCADE;
DROP TABLE IF EXISTS employee_document_categories CASCADE;

-- Drop custom types
DROP TYPE IF EXISTS employee_document_status CASCADE;

-- Skip removing storage bucket because of trigger permissions
-- DELETE FROM storage.buckets WHERE id = 'employee-documents';
