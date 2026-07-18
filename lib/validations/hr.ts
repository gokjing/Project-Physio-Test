import { z } from 'zod';
import { EMPLOYEE_STATUSES, EMPLOYMENT_TYPES } from '../../types/hr';

const nullableText = z.string().trim().optional().nullable();
const nullableDate = z.string().optional().nullable();
const nullableUuid = z.preprocess(
  value => value === '' ? null : value,
  z.string().uuid('Invalid selection.').optional().nullable()
);
const nullableEmploymentType = z.preprocess(
  value => value === '' ? null : value,
  z.enum(EMPLOYMENT_TYPES).optional().nullable()
);

export const CreateEmployeeSchema = z.object({
  address: nullableText,
  email: z.string().email('Invalid email address.').or(z.literal('')).optional().nullable(),
  emergency_contact_name: nullableText,
  emergency_contact_phone: nullableText,
  employee_code: nullableText,
  employee_status: z.enum(EMPLOYEE_STATUSES).default('Probation'),
  employment_type: nullableEmploymentType,
  end_date: nullableDate,
  full_name: z.string().trim().min(1, 'Full name is required.'),
  location_id: z.string().uuid('Branch / Location is required.'),
  manager_id: nullableUuid,
  notes: nullableText,
  phone: nullableText,
  position: nullableText,
  start_date: nullableDate,
  user_id: nullableUuid,
  annual_leave_entitlement: z.preprocess(
    val => val === '' || val === undefined || val === null ? 14 : Number(val),
    z.number().min(0, 'Entitlement cannot be negative.')
  ).default(14),
  cv_url: nullableText,
  cv_name: nullableText,
});

export const UpdateEmployeeSchema = CreateEmployeeSchema.partial();
