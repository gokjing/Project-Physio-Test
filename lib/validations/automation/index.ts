import { z } from 'zod';

export const AutomationFileKeySchema = z.enum(['patients', 'appointments', 'invoices', 'invoice_items']);
export const AutomationImportTypeSchema = z.enum(['patients', 'appointments', 'invoices', 'invoice_items']);

export const AutomationFileConfigSchema = z.object({
  id: z.string().uuid().optional(),
  file_key: AutomationFileKeySchema,
  display_name: z.string().min(1),
  erp_export_label: z.string().min(1),
  import_type: AutomationImportTypeSchema,
  run_order: z.coerce.number().int().min(1).max(20),
  required: z.coerce.boolean().default(true),
  enabled: z.coerce.boolean().default(true),
  min_row_count: z.coerce.number().int().min(0).default(1),
});

export const AutomationRecipientSchema = z.object({
  id: z.string().uuid().optional(),
  email: z.string().email(),
  active: z.coerce.boolean().default(true),
});

export const AutomationSettingsSchema = z.object({
  location_id: z.string().uuid().optional(),
  enabled: z.coerce.boolean().default(false),
  daily_run_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:mm format.'),
  timezone: z.string().min(1),
  erp_login_url: z.string().url().or(z.literal('')).nullable().optional(),
  erp_export_url: z.string().url().or(z.literal('')).nullable().optional(),
  erp_username: z.string().or(z.literal('')).nullable().optional(),
  erp_password: z.string().or(z.literal('')).nullable().optional(),
  send_success_email: z.coerce.boolean().default(true),
  send_failure_email: z.coerce.boolean().default(true),
  email_subject_prefix: z.string().min(1).default('[Physio & Rehab Center ERP Import]'),
  files: z.array(AutomationFileConfigSchema).min(1),
  recipients: z.array(AutomationRecipientSchema).default([]),
});

export const CreateAutomationRunSchema = z.object({
  location_id: z.string().uuid().optional(),
  run_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  triggered_by: z.string().min(1).default('manual'),
  force: z.coerce.boolean().optional().default(false),
});

export type AutomationSettingsInput = z.infer<typeof AutomationSettingsSchema>;
export type AutomationFileKey = z.infer<typeof AutomationFileKeySchema>;
export type AutomationImportType = z.infer<typeof AutomationImportTypeSchema>;
