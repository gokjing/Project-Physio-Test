import { createClient } from '../supabase/server';
import { OPPORTUNITY_STAGES, OpportunityStage } from '../../constants/crm-stages';
import { enrichPartner } from './schema-fallback';

export async function getPipelineReport(locationId: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  let query = supabase
    .from('crm_opportunities')
    .select('*')
    .eq('location_id', locationId);

  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  const { data: opportunities, error } = await query;

  if (error) throw error;

  const stageSummary = Object.fromEntries(
    OPPORTUNITY_STAGES.map(stage => [stage, { count: 0, totalValue: 0 }])
  ) as Record<OpportunityStage, { count: number; totalValue: number }>;

  let activeValue = 0;
  let wonValue = 0;
  let lostValue = 0;
  let wonCount = 0;
  let lostCount = 0;
  let weightedValue = 0;

  for (const opp of (opportunities || [])) {
    const stage = OPPORTUNITY_STAGES.includes(opp.stage as OpportunityStage) ? opp.stage as OpportunityStage : 'prospect';
    const value = opp.value || 0;
    const probability = opp.probability || 0;

    if (stageSummary[stage]) {
      stageSummary[stage].count += 1;
      stageSummary[stage].totalValue += value;
    }

    if (stage === 'active_referrer') {
      wonValue += value;
      wonCount += 1;
    } else if (stage === 'inactive') {
      lostValue += value;
      lostCount += 1;
    } else {
      activeValue += value;
      weightedValue += value * (probability / 100);
    }
  }

  const winRateByCount = (wonCount + lostCount) > 0 ? (wonCount / (wonCount + lostCount)) * 100 : 0;
  const winRateByValue = (wonValue + lostValue) > 0 ? (wonValue / (wonValue + lostValue)) * 100 : 0;

  return {
    stageSummary,
    weightedValue,
    metrics: {
      activePipelineValue: activeValue,
      weightedValue,
      wonValue,
      lostValue,
      totalCount: opportunities?.length || 0,
      wonCount,
      lostCount,
      winRateByCount,
      winRateByValue,
    },
  };
}

export async function getPartnerActivityReport(locationId: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  // Fetch all partners
  let partnerQuery = supabase
    .from('partners')
    .select('id, company_name')
    .eq('location_id', locationId)
    .neq('status', 'archived');

  if (user && user.role !== 'super_admin') {
    partnerQuery = partnerQuery.eq('created_by', user.id);
  }

  const { data: partners, error: partnerErr } = await partnerQuery;

  if (partnerErr) throw partnerErr;

  // Fetch activities
  let activityQuery = supabase
    .from('crm_activities')
    .select('id, type, partner_id')
    .eq('location_id', locationId);

  if (user && user.role !== 'super_admin') {
    activityQuery = activityQuery.eq('created_by', user.id);
  }

  const { data: activities, error: activityErr } = await activityQuery;

  if (activityErr) throw activityErr;

  const activityByPartner: Record<string, { partnerId: string; partnerName: string; typeCounts: Record<string, number>; total: number }> = {};

  for (const p of (partners || [])) {
    activityByPartner[p.id] = {
      partnerId: p.id,
      partnerName: p.company_name,
      typeCounts: { call: 0, meeting: 0, email: 0, task: 0, other: 0 },
      total: 0,
    };
  }

  for (const act of (activities || [])) {
    if (act.partner_id && activityByPartner[act.partner_id]) {
      const type = act.type || 'other';
      if (activityByPartner[act.partner_id].typeCounts[type] !== undefined) {
        activityByPartner[act.partner_id].typeCounts[type] += 1;
      } else {
        activityByPartner[act.partner_id].typeCounts.other += 1;
      }
      activityByPartner[act.partner_id].total += 1;
    }
  }

  return Object.values(activityByPartner);
}

export async function getContactCoverageReport(locationId: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  // Fetch partners
  let partnerQuery = supabase
    .from('partners')
    .select('id, company_name')
    .eq('location_id', locationId)
    .neq('status', 'archived');

  if (user && user.role !== 'super_admin') {
    partnerQuery = partnerQuery.eq('created_by', user.id);
  }

  const { data: partners, error: partnerErr } = await partnerQuery;

  if (partnerErr) throw partnerErr;

  // Fetch contacts
  let contactQuery = supabase
    .from('contacts')
    .select('id, partner_id')
    .eq('location_id', locationId)
    .neq('status', 'archived');

  if (user && user.role !== 'super_admin') {
    contactQuery = contactQuery.eq('created_by', user.id);
  }

  const { data: contacts, error: contactErr } = await contactQuery;

  if (contactErr) throw contactErr;

  const partnerContactCount: Record<string, { partnerId: string; partnerName: string; contactCount: number }> = {};
  for (const p of (partners || [])) {
    partnerContactCount[p.id] = {
      partnerId: p.id,
      partnerName: p.company_name,
      contactCount: 0,
    };
  }

  for (const c of (contacts || [])) {
    if (c.partner_id && partnerContactCount[c.partner_id]) {
      partnerContactCount[c.partner_id].contactCount += 1;
    }
  }

  const coverageDetails = Object.values(partnerContactCount);
  const orphanedPartners = coverageDetails.filter((p) => p.contactCount === 0);

  const totalPartners = partners?.length || 0;
  const totalContacts = contacts?.length || 0;
  const ratio = totalPartners > 0 ? totalContacts / totalPartners : 0;

  return {
    coverageDetails,
    coverageRatio: ratio,
    orphanedAccounts: orphanedPartners,
    metrics: {
      totalPartners,
      totalContacts,
      orphanedPartnersCount: orphanedPartners.length,
      contactToPartnerRatio: ratio,
    },
    orphanedPartners,
  };
}

export async function getTaskCompletionReport(locationId: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  let query = supabase
    .from('crm_tasks')
    .select('*')
    .eq('location_id', locationId)
    .neq('status', 'archived');

  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  const { data: tasks, error } = await query;

  if (error) throw error;

  let totalTasks = 0;
  let doneTasks = 0;
  const priorityBreakdown: Record<string, { total: number; done: number; rate: number }> = {
    low: { total: 0, done: 0, rate: 0 },
    medium: { total: 0, done: 0, rate: 0 },
    high: { total: 0, done: 0, rate: 0 },
    critical: { total: 0, done: 0, rate: 0 },
  };

  const now = new Date();
  const overdueTasks: any[] = [];

  for (const t of (tasks || [])) {
    totalTasks += 1;
    const isDone = t.status === 'done';
    if (isDone) doneTasks += 1;

    const p = t.priority;
    if (priorityBreakdown[p]) {
      priorityBreakdown[p].total += 1;
      if (isDone) priorityBreakdown[p].done += 1;
    }

    // Check overdue
    if (!isDone && t.due_date) {
      const dueDate = new Date(t.due_date);
      if (dueDate < now) {
        overdueTasks.push(t);
      }
    }
  }

  // Calculate rates
  const overallCompletionRate = totalTasks > 0 ? (doneTasks / totalTasks) * 100 : 0;
  for (const k of Object.keys(priorityBreakdown)) {
    const item = priorityBreakdown[k];
    item.rate = item.total > 0 ? (item.done / item.total) * 100 : 0;
  }

  return {
    completionRate: overallCompletionRate,
    metrics: {
      totalActiveTasks: totalTasks,
      completedTasks: doneTasks,
      completionRate: overallCompletionRate,
      overdueTasksCount: overdueTasks.length,
    },
    priorityBreakdown,
    overdueTasks,
  };
}
export async function getReferralPerformanceReport(locationId: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  let partnersQuery = supabase
    .from('partners')
    .select('*')
    .eq('location_id', locationId)
    .neq('status', 'archived');

  if (user && user.role !== 'super_admin') {
    partnersQuery = partnersQuery.eq('created_by', user.id);
  }

  const [partnersResult, referralsResult] = await Promise.all([
    partnersQuery,
    supabase
      .from('mv_partner_referrals' as any)
      .select('*')
      .eq('location_id', locationId),
  ]);

  if (partnersResult.error) throw partnersResult.error;
  if (referralsResult.error) throw referralsResult.error;

  const enrichedPartners = (partnersResult.data || []).map(enrichPartner);
  const partnerMap = new Map(
    enrichedPartners.map((partner: any) => [partner.id, partner])
  );

  const grouped: Record<string, {
    channel: string;
    clientSourceCategory: string;
    clientSourceDetail: string | null;
    partnerId: string;
    partnerName: string;
    referralId: string | null;
    commissionRate: number;
    firstVisitRevenue: number;
    totalRevenue: number;
    totalPatients: number;
    totalSessions: number;
    firstVisitSessionsTotal: number;
    averageFirstVisitSessions: number;
    commissionOwed: number;
    monthly: Array<{
      month: string;
      year: number;
      channel: string;
      firstVisitRevenue: number;
      referralRevenue: number;
      referralPatients: number;
      referralSessions: number;
      firstVisitSessionsTotal: number;
      averageFirstVisitSessions: number;
    }>;
  }> = {};

  for (const partner of enrichedPartners) {
    const channel = channelFromReferralId(partner.referral_id);
    const key = `${partner.id}:${channel}`;
    grouped[key] = {
      channel,
      clientSourceCategory: 'Referral',
      clientSourceDetail: partner.referral_id || null,
      partnerId: partner.id,
      partnerName: partner.company_name,
      referralId: partner.referral_id || null,
      commissionRate: Number(partner.commission_rate) || 0,
      firstVisitRevenue: 0,
      totalRevenue: 0,
      totalPatients: 0,
      totalSessions: 0,
      firstVisitSessionsTotal: 0,
      averageFirstVisitSessions: 0,
      commissionOwed: 0,
      monthly: [],
    };
  }

  for (const referral of (referralsResult.data || []) as any[]) {
    const partner = partnerMap.get(referral.partner_id);
    if (!partner) continue;

    const channel = referral.client_source_label || channelFromReferralId(partner.referral_id);
    const key = `${referral.partner_id}:${channel}`;
    if (!grouped[key]) {
      grouped[key] = {
        channel,
        clientSourceCategory: referral.client_source_category || 'Referral',
        clientSourceDetail: referral.client_source_detail || partner.referral_id || null,
        partnerId: referral.partner_id,
        partnerName: referral.partner_name || partner.company_name,
        referralId: referral.referral_id || partner.referral_id || null,
        commissionRate: Number(partner.commission_rate) || 0,
        firstVisitRevenue: 0,
        totalRevenue: 0,
        totalPatients: 0,
        totalSessions: 0,
        firstVisitSessionsTotal: 0,
        averageFirstVisitSessions: 0,
        commissionOwed: 0,
        monthly: [],
      };
    }

    const entry = grouped[key];
    const referralRevenue = Number(referral.referral_revenue) || 0;
    const firstVisitRevenue = Number(referral.first_visit_revenue_total) || 0;
    const referralPatients = Number(referral.referral_patients) || 0;
    const referralSessions = Number(referral.referral_sessions) || 0;
    const firstVisitSessionsTotal = Number(referral.first_visit_sessions_total) || 0;

    entry.totalRevenue += referralRevenue;
    entry.firstVisitRevenue += firstVisitRevenue;
    entry.totalPatients += referralPatients;
    entry.totalSessions += referralSessions;
    entry.firstVisitSessionsTotal += firstVisitSessionsTotal;
    entry.monthly.push({
      month: referral.month,
      year: Number(referral.year) || Number(String(referral.month).slice(0, 4)) || 0,
      channel,
      firstVisitRevenue,
      referralRevenue,
      referralPatients,
      referralSessions,
      firstVisitSessionsTotal,
      averageFirstVisitSessions: Number(referral.average_first_visit_sessions) || 0,
    });
  }

  for (const entry of Object.values(grouped)) {
    entry.monthly.sort((a, b) => a.month.localeCompare(b.month));
    entry.averageFirstVisitSessions = entry.totalPatients > 0 ? entry.firstVisitSessionsTotal / entry.totalPatients : 0;
    entry.commissionOwed = entry.totalRevenue * (entry.commissionRate / 100);
  }

  const partners = Object.values(grouped)
    .filter(partner => partner.totalPatients > 0 || partner.referralId)
    .sort((a, b) => b.totalRevenue - a.totalRevenue || b.totalPatients - a.totalPatients || a.partnerName.localeCompare(b.partnerName));
  const monthlyPatientTrend = buildMonthlyPatientTrend(partners);
  const channelMonthlyPerformance = buildChannelMonthlyPerformance(partners);
  const totalFirstVisitSessions = partners.reduce((sum, partner) => sum + partner.firstVisitSessionsTotal, 0);
  const totalPatients = partners.reduce((sum, partner) => sum + partner.totalPatients, 0);
  const totalFirstVisitRevenue = partners.reduce((sum, partner) => sum + partner.firstVisitRevenue, 0);

  return {
    partners,
    monthlyPatientTrend,
    channelMonthlyPerformance,
    totals: {
      totalRevenue: partners.reduce((sum, partner) => sum + partner.totalRevenue, 0),
      totalFirstVisitRevenue,
      totalPatients,
      totalSessions: partners.reduce((sum, partner) => sum + partner.totalSessions, 0),
      averageFirstVisitSessions: totalPatients > 0 ? totalFirstVisitSessions / totalPatients : 0,
      totalCommission: partners.reduce((sum, partner) => sum + partner.commissionOwed, 0),
    },
  };
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function channelFromReferralId(value: string | null | undefined) {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized.startsWith('NONCLIN')) return 'Non-Clinical';
  if (normalized.startsWith('CLIN')) return 'Clinical';
  return 'Clinical';
}

function monthParts(month: string, fallbackYear = 0) {
  const value = String(month || '');
  const year = Number(value.slice(0, 4)) || fallbackYear;
  const monthNumber = Number(value.slice(5, 7)) || 1;
  return {
    year,
    month: monthNumber,
    monthLabel: MONTH_LABELS[Math.max(0, Math.min(11, monthNumber - 1))],
  };
}

function buildMonthlyPatientTrend(partners: Array<{ monthly: Array<{ month: string; year: number; referralPatients: number }> }>) {
  const grouped = new Map<string, { year: number; month: number; monthLabel: string; referredPatients: number }>();

  for (const partner of partners) {
    for (const row of partner.monthly) {
      const parts = monthParts(row.month, row.year);
      const key = `${parts.year}-${parts.month}`;
      const current = grouped.get(key) || { ...parts, referredPatients: 0 };
      current.referredPatients += row.referralPatients;
      grouped.set(key, current);
    }
  }

  return [...grouped.values()].sort((a, b) => a.year - b.year || a.month - b.month);
}

function buildChannelMonthlyPerformance(partners: Array<{ monthly: Array<{ month: string; year: number; channel: string; referralPatients: number; firstVisitSessionsTotal: number }> }>) {
  const grouped = new Map<string, {
    year: number;
    month: number;
    monthLabel: string;
    clinicalPatients: number;
    nonClinicalPatients: number;
    clinicalFirstVisitSessionsTotal: number;
    nonClinicalFirstVisitSessionsTotal: number;
    clinicalAverageFirstVisitSessions: number;
    nonClinicalAverageFirstVisitSessions: number;
  }>();

  for (const partner of partners) {
    for (const row of partner.monthly) {
      const parts = monthParts(row.month, row.year);
      const key = `${parts.year}-${parts.month}`;
      const current = grouped.get(key) || {
        ...parts,
        clinicalPatients: 0,
        nonClinicalPatients: 0,
        clinicalFirstVisitSessionsTotal: 0,
        nonClinicalFirstVisitSessionsTotal: 0,
        clinicalAverageFirstVisitSessions: 0,
        nonClinicalAverageFirstVisitSessions: 0,
      };

      if (row.channel === 'Non-Clinical') {
        current.nonClinicalPatients += row.referralPatients;
        current.nonClinicalFirstVisitSessionsTotal += row.firstVisitSessionsTotal;
      } else {
        current.clinicalPatients += row.referralPatients;
        current.clinicalFirstVisitSessionsTotal += row.firstVisitSessionsTotal;
      }

      grouped.set(key, current);
    }
  }

  return [...grouped.values()]
    .map(row => ({
      ...row,
      clinicalAverageFirstVisitSessions: row.clinicalPatients > 0 ? row.clinicalFirstVisitSessionsTotal / row.clinicalPatients : 0,
      nonClinicalAverageFirstVisitSessions: row.nonClinicalPatients > 0 ? row.nonClinicalFirstVisitSessionsTotal / row.nonClinicalPatients : 0,
    }))
    .sort((a, b) => a.year - b.year || a.month - b.month);
}

