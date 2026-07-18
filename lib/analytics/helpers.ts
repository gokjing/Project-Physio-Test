import { AnalyticsDateRange } from '../../types/analytics';

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function dateFromIso(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export function getMTDRange(date: string | Date): AnalyticsDateRange {
  const end = typeof date === 'string' ? dateFromIso(date) : date;
  return {
    from: toIsoDate(new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1))),
    to: toIsoDate(end),
  };
}

export function getSameMTDLastYearRange(date: string | Date): AnalyticsDateRange {
  const end = typeof date === 'string' ? dateFromIso(date) : date;
  const year = end.getUTCFullYear() - 1;
  const month = end.getUTCMonth();
  const day = Math.min(
    end.getUTCDate(),
    new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  );

  return {
    from: toIsoDate(new Date(Date.UTC(year, month, 1))),
    to: toIsoDate(new Date(Date.UTC(year, month, day))),
  };
}

export function getYTDRange(date: string | Date): AnalyticsDateRange {
  const end = typeof date === 'string' ? dateFromIso(date) : date;
  return {
    from: toIsoDate(new Date(Date.UTC(end.getUTCFullYear(), 0, 1))),
    to: toIsoDate(end),
  };
}

export function getLastCalendarYearRange(date: string | Date): AnalyticsDateRange {
  const end = typeof date === 'string' ? dateFromIso(date) : date;
  const year = end.getUTCFullYear() - 1;
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export function getSameYTDLastYearRange(date: string | Date): AnalyticsDateRange {
  const end = typeof date === 'string' ? dateFromIso(date) : date;
  const year = end.getUTCFullYear() - 1;
  const month = end.getUTCMonth();
  const day = Math.min(
    end.getUTCDate(),
    new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  );

  return {
    from: `${year}-01-01`,
    to: toIsoDate(new Date(Date.UTC(year, month, day))),
  };
}

export function monthStart(date: string): string {
  return getMTDRange(date).from;
}

export function daysInMonth(date: string): number {
  const value = dateFromIso(date);
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0)).getUTCDate();
}

export function elapsedMonthDays(date: string): number {
  return dateFromIso(date).getUTCDate();
}

export function safeDivide(numerator: number, denominator: number): number {
  if (!denominator || !Number.isFinite(denominator)) {
    return 0;
  }

  return numerator / denominator;
}

export function percent(numerator: number, denominator: number): number {
  return round(safeDivide(numerator, denominator) * 100);
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function numeric(value: unknown): number {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
}

export function proratedMonthTarget(target: number, endDate: string): number {
  return round(target * elapsedMonthDays(endDate) / daysInMonth(endDate));
}

export function sumTargetsForRange<T extends { target_month: string; target_revenue: unknown; target_sessions: unknown }>(
  targets: T[],
  range: AnalyticsDateRange
) {
  const endMonth = monthStart(range.to);

  return targets.reduce((result, target) => {
    const revenue = numeric(target.target_revenue);
    const sessions = numeric(target.target_sessions);
    const partialEndMonth = target.target_month === endMonth;

    result.revenue += partialEndMonth ? proratedMonthTarget(revenue, range.to) : revenue;
    result.sessions += partialEndMonth ? proratedMonthTarget(sessions, range.to) : sessions;
    return result;
  }, { revenue: 0, sessions: 0 });
}

export function countWorkingDays(
  appointments: Array<{ appointment_start: string; employee_id: string | null; is_completed: boolean }>,
  employeeId: string | null
) {
  return new Set(
    appointments
      .filter(row => row.is_completed && row.employee_id === employeeId)
      .map(row => row.appointment_start.slice(0, 10))
  ).size;
}
