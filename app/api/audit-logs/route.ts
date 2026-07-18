import { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, paginated } from '../../../lib/api/response';
import { ValidationError } from '../../../lib/api/errors';
import { listAuditLogs } from '../../../lib/db/audit';
import { requireAuth, requireFunctionPermission, requireRole } from '../../../lib/supabase/permissions';

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Date must be valid.');

const AuditLogQuerySchema = z.object({
  location_id: z.string().uuid().optional(),
  table_name: z.string().trim().min(1).max(100).optional(),
  user_id: z.string().uuid().optional(),
  from: IsoDateSchema.optional(),
  to: IsoDateSchema.optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
}).refine(data => !data.from || !data.to || data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    requireRole(user, ['admin', 'super_admin']);
    await requireFunctionPermission(user, 'audit.logs.read');

    const parsed = AuditLogQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid audit log query.', parsed.error.flatten());
    }

    const locationId = user.role === 'super_admin'
      ? parsed.data.location_id || null
      : user.location_id;
    const { logs, total } = await listAuditLogs(locationId, {
      tableName: parsed.data.table_name,
      userId: parsed.data.user_id,
      from: parsed.data.from,
      to: parsed.data.to,
      page: parsed.data.page,
      limit: parsed.data.limit,
    });

    return paginated(logs, total, parsed.data.page, parsed.data.limit);
  } catch (error: any) {
    return err(error);
  }
}
