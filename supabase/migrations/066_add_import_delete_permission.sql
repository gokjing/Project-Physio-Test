-- Add permission key for deleting uploaded import runs.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'import.delete';
