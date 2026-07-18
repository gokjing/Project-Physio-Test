import { z } from 'zod';

function isBlankOrNA(value: string | null | undefined) {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return normalized === '' || normalized === 'n/a' || normalized === 'na';
}

function isValidOptionalDate(value: string | null | undefined) {
  return isBlankOrNA(value) || !isNaN(Date.parse(value || ''));
}

// Schema for staging_patients row
export const StagingPatientSchema = z.object({
  patient_code: z.string().optional().nullable(),
  patient_no: z.string().optional().nullable(),
  phone_number: z.string().optional().nullable(),
  first_name: z.string().min(1, 'First name is required.'),
  last_name: z.string().min(1, 'Last name is required.'),
  date_of_birth: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Date of birth must be a valid date format.',
    })
    .optional()
    .nullable(),
  gender: z.string().optional().nullable(),
  patient_acquired_at: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Patient acquired at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  source_partner_name: z.string().optional().nullable(),
  referral_type: z.string().optional().nullable(),
  referral_extra_information: z.string().optional().nullable(),
  referring_doctor: z.string().optional().nullable(),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
}).superRefine((row, ctx) => {
  if (!row.patient_code?.trim() && !row.patient_no?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Patient code or patient no is required.',
      path: ['patient_code'],
    });
  }
});

// Schema for staging_therapists row
export const StagingTherapistSchema = z.object({
  therapist_code: z.string().min(1, 'Therapist code is required.'),
  full_name: z.string().min(1, 'Full name is required.'),
  specialization: z.string().optional().nullable(),
  status: z
    .string()
    .refine(val => !val || ['active', 'inactive'].includes(val.toLowerCase()), {
      message: 'Status must be active or inactive.',
    })
    .optional()
    .nullable(),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
});

// Schema for staging_services row
export const StagingServiceSchema = z.object({
  service_code: z.string().min(1, 'Service code is required.'),
  name: z.string().min(1, 'Service name is required.'),
  category: z.string().optional().nullable(),
  default_price: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Default price must be a valid number.',
    })
    .optional()
    .nullable(),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
});

// Schema for staging_appointments row
export const StagingAppointmentSchema = z.object({
  patient_code: z.string().min(1, 'Patient code is required.'),
  therapist_code: z.string().min(1, 'Therapist code is required.'),
  service_code: z.string().min(1, 'Service code is required.'),
  scheduled_at: z
    .string()
    .min(1, 'Scheduled at is required.')
    .refine(val => !isNaN(Date.parse(val)), {
      message: 'Scheduled at must be a valid datetime format.',
    }),
  end_at: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'End at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  status: z
    .string()
    .refine(val => ['completed', 'cancelled', 'no_show'].includes(val.toLowerCase()), {
      message: 'Status must be completed, cancelled, or no_show.',
    }),
  revenue: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Revenue must be a valid number.',
    })
    .optional()
    .nullable(),
  patient_arrived: z.string().optional().nullable(),
  did_not_arrive: z.string().optional().nullable(),
  cancellation_time: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Cancellation time must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
});

// Schema for staging_invoices row
export const StagingInvoiceSchema = z.object({
  patient_code: z.string().min(1, 'Patient code is required.'),
  invoice_number: z.string().min(1, 'Invoice number is required.'),
  amount: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Amount must be a valid number.',
    })
    .optional()
    .nullable(),
  issued_at: z
    .string()
    .min(1, 'Issued at is required.')
    .refine(val => !isNaN(Date.parse(val)), {
      message: 'Issued at must be a valid datetime format.',
    }),
  issue_time: z.string().optional().nullable(),
  business: z.string().optional().nullable(),
  status: z.string().optional().nullable(),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
});

// Schema for staging_invoice_items row
export const StagingInvoiceItemSchema = z.object({
  invoice_item_code: z.string().optional().nullable(),
  invoice_number: z.string().min(1, 'Invoice number is required.'),
  invoice_date: z
    .string()
    .min(1, 'Invoice date is required.')
    .refine(val => !isNaN(Date.parse(val)), {
      message: 'Invoice date must be a valid datetime format.',
    }),
  patient_code: z.string().min(1, 'Patient code is required.'),
  item_code: z.string().optional().nullable(),
  name: z.string().min(1, 'Item name is required.'),
  type: z.string().min(1, 'Item type is required.'),
  unit_price: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Unit price must be a valid number.',
    })
    .optional()
    .nullable(),
  quantity: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Quantity must be a valid number.',
    })
    .optional()
    .nullable(),
  total: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Total must be a valid number.',
    })
    .optional()
    .nullable(),
  practitioner_id: z.string().optional().nullable(),
  practitioner: z.string().optional().nullable(),
  business: z.string().optional().nullable(),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(val => !val || !isNaN(Date.parse(val)), {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
});

// Schema for staging_payments row
export const StagingPaymentSchema = z.object({
  invoice_number: z.string().min(1, 'Invoice number is required.'),
  amount_paid: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Amount paid must be a valid number.',
    })
    .optional()
    .nullable(),
  payment_method: z.string().optional().nullable(),
  paid_at: z
    .string()
    .min(1, 'Paid at is required.')
    .refine(val => !isNaN(Date.parse(val)), {
      message: 'Paid at must be a valid datetime format.',
    }),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
});

// Schema for staging_package_usages row
export const StagingPackageUsageSchema = z.object({
  package_usage_id: z.string().min(1, 'Package usage ID is required.'),
  package_usage: z.string().optional().nullable(),
  package_id: z.string().optional().nullable(),
  package_name: z.string().min(1, 'Package name is required.'),
  package_price: z
    .string()
    .refine(val => !val || !isNaN(Number(val)), {
      message: 'Package price must be a valid number.',
    })
    .optional()
    .nullable(),
  patient_code: z.string().min(1, 'Patient ID is required.'),
  patient_full_name: z.string().min(1, 'Patient full name is required.'),
  patient_first_name: z.string().optional().nullable(),
  patient_last_name: z.string().optional().nullable(),
  expired: z.string().optional().nullable(),
  package_purchased: z
    .string()
    .min(1, 'Package purchased is required.')
    .refine(val => !isNaN(Number(val)), {
      message: 'Package purchased must be a valid number.',
    }),
  quantity: z
    .string()
    .min(1, 'Quantity is required.')
    .refine(val => !isNaN(Number(val)), {
      message: 'Quantity must be a valid number.',
    }),
  used: z
    .string()
    .min(1, 'Used is required.')
    .refine(val => !isNaN(Number(val)), {
      message: 'Used must be a valid number.',
    }),
  remaining: z
    .string()
    .min(1, 'Remaining is required.')
    .refine(val => !isNaN(Number(val)), {
      message: 'Remaining must be a valid number.',
    }),
  purchased_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Purchased at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  transferred_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Transferred at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  expired_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Expired at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  invoice_id_raw: z.string().optional().nullable(),
  invoice_number: z.string().optional().nullable(),
  appointment_date: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Appointment date must be a valid datetime format.',
    })
    .optional()
    .nullable(),
  practitioner: z.string().optional().nullable(),
  business: z.string().min(1, 'Business is required.'),
  archived: z.string().optional().nullable(),
  archived_at: z
    .string()
    .refine(isValidOptionalDate, {
      message: 'Archived at must be a valid datetime format.',
    })
    .optional()
    .nullable(),
}).superRefine((row, ctx) => {
  if (!row.invoice_id_raw?.trim() && !row.invoice_number?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invoice ID or invoice no is required.',
      path: ['invoice_number'],
    });
  }

  const quantity = Number(row.quantity);
  const used = Number(row.used);
  const remaining = Number(row.remaining);

  if (
    Number.isFinite(quantity) &&
    Number.isFinite(used) &&
    Number.isFinite(remaining) &&
    Math.abs(quantity - used - remaining) > 0.0001
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Quantity must equal Used plus Remaining.',
      path: ['remaining'],
    });
  }
});

export type StagingPatient = z.infer<typeof StagingPatientSchema>;
export type StagingTherapist = z.infer<typeof StagingTherapistSchema>;
export type StagingService = z.infer<typeof StagingServiceSchema>;
export type StagingAppointment = z.infer<typeof StagingAppointmentSchema>;
export type StagingInvoice = z.infer<typeof StagingInvoiceSchema>;
export type StagingInvoiceItem = z.infer<typeof StagingInvoiceItemSchema>;
export type StagingPayment = z.infer<typeof StagingPaymentSchema>;
export type StagingPackageUsage = z.infer<typeof StagingPackageUsageSchema>;
