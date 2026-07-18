import { z } from 'zod';

export const CreateLeaveRequestSchema = z.object({
  leave_type: z.enum(['Annual', 'Medical', 'Compassionate', 'Unpaid']),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date format.'),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date format.'),
  is_half_day: z.boolean().default(false),
  half_day_period: z.enum(['AM', 'PM']).optional().nullable(),
  reason: z.string().trim().max(1000, 'Reason cannot exceed 1000 characters.').optional().nullable(),
}).superRefine((data, ctx) => {
  const start = new Date(data.start_date);
  const end = new Date(data.end_date);

  if (isNaN(start.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invalid start date.',
      path: ['start_date'],
    });
    return;
  }

  if (isNaN(end.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invalid end date.',
      path: ['end_date'],
    });
    return;
  }

  if (end < start) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'End date must be on or after start date.',
      path: ['end_date'],
    });
  }

  if (data.is_half_day) {
    if (data.start_date !== data.end_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Half-day requests must have identical start and end dates.',
        path: ['end_date'],
      });
    }

    if (!data.half_day_period) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Half-day period (AM/PM) is required.',
        path: ['half_day_period'],
      });
    }
  }
});

export const ReviewLeaveRequestSchema = z.object({
  status: z.enum(['Approved', 'Rejected']),
  rejection_reason: z.string().trim().optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.status === 'Rejected' && (!data.rejection_reason || data.rejection_reason.trim() === '')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Rejection reason is required when rejecting a leave request.',
      path: ['rejection_reason'],
    });
  }
});
