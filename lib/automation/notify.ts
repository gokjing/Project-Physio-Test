import { getDailyPerformance } from '../analytics/daily-performance';
import { createAdminClient } from '../supabase/server';
import { getAutomationSettings } from './settings';

export async function buildAutomationSnapshot(locationId: string, runDate: string) {
  try {
    const daily = await getDailyPerformance(locationId, { from: runDate, to: runDate }, {
      productType: 'overall',
      serviceCategory: null,
    });

    return {
      date_range: daily.date_range,
      sales: daily.sales,
      sessions: daily.sessions,
    };
  } catch (error: any) {
    return {
      error: error?.message || 'Unable to build daily performance snapshot.',
    };
  }
}

export async function sendAutomationEmail(runId: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTOMATION_EMAIL_FROM;
  if (!apiKey || !from) {
    return { skipped: true, reason: 'RESEND_API_KEY or AUTOMATION_EMAIL_FROM is not configured.' };
  }

  const supabase = createAdminClient() as any;
  const { data: run, error } = await supabase
    .from('automation_runs')
    .select('*, automation_run_files(*)')
    .eq('id', runId)
    .single();

  if (error) throw error;

  const settings = await getAutomationSettings(run.location_id);
  const shouldSend = run.status === 'completed' ? settings.send_success_email : settings.send_failure_email;
  if (!shouldSend) return { skipped: true, reason: 'Email disabled for this run status.' };

  const recipients = (settings.recipients || []).filter((recipient: any) => recipient.active).map((recipient: any) => recipient.email);
  if (!recipients.length) return { skipped: true, reason: 'No active automation email recipients.' };

  const files = [...(run.automation_run_files || [])].sort((a: any, b: any) => a.file_key.localeCompare(b.file_key));
  const subject = `${settings.email_subject_prefix} ${run.status === 'completed' ? 'Success' : 'Attention needed'} - ${run.run_date}`;
  const html = [
    `<h2>ERP automation ${run.status}</h2>`,
    `<p><strong>Date:</strong> ${run.run_date}</p>`,
    `<p><strong>Status:</strong> ${run.status}</p>`,
    '<h3>Files</h3>',
    '<ul>',
    ...files.map((file: any) => `<li>${file.file_key}: ${file.status} (${file.row_count || 0} rows)</li>`),
    '</ul>',
    run.error_summary ? `<pre>${escapeHtml(JSON.stringify(run.error_summary, null, 2))}</pre>` : '',
    run.snapshot ? `<h3>Daily Snapshot</h3><pre>${escapeHtml(JSON.stringify(run.snapshot, null, 2))}</pre>` : '',
  ].join('');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `automation-run-${run.id}-${run.status}`,
    },
    body: JSON.stringify({ from, to: recipients, subject, html }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result?.message || 'Failed to send automation email.');
  }

  return { skipped: false, result };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
