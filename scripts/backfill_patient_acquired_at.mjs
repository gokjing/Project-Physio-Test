import path from 'node:path';
import fs from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { parseFile } from '../lib/import/parser.ts';

process.loadEnvFile('.env.local');

const DEFAULT_SOURCE_FILES = [
  path.resolve(
    'C:/Users/thais/OneDrive/Desktop/OneDrive/Desktop/Code/Web Dashboard/source_data/historical_data/Patients-MedicalMet-18052026081228-From01012023-To30042026.csv',
  ),
  path.resolve(
    'C:/Users/thais/OneDrive/Desktop/OneDrive/Desktop/Code/Web Dashboard/source_data/historical_data/May 2026/Patients-MedicalMet-01062026111000-From01052026-To31052026.csv',
  ),
];
const APPLY = process.argv.includes('--apply');
const SOURCE_FILES = sourceFilesFromArgs();
const UPDATE_CONCURRENCY = Number(process.env.PATIENT_ACQUIRED_BACKFILL_CONCURRENCY || 20);

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  assertEnv();

  const updatesByPatientCode = new Map();
  for (const sourceFile of SOURCE_FILES) {
    const sourceBuffer = await fs.readFile(sourceFile);
    const { rows } = parseFile(sourceBuffer, path.basename(sourceFile));
    for (const row of rows) {
      const patientCode = text(row['Patient ID']);
      const patientAcquiredAt = normalizeDate(row['Created At']);
      if (!patientCode || !patientAcquiredAt) continue;

      updatesByPatientCode.set(patientCode, {
        patient_code: patientCode,
        patient_acquired_at: patientAcquiredAt,
        source_file: path.basename(sourceFile),
      });
    }
  }

  const updates = [...updatesByPatientCode.values()];

  if (!APPLY) {
    console.log(JSON.stringify({
      mode: 'dry_run',
      files: SOURCE_FILES,
      updates: updates.length,
      message: 'Run with --apply after applying migration 020_patient_acquired_at.sql.',
    }, null, 2));
    return;
  }

  const locationId = await getDefaultLocationId();
  let matched = 0;
  let attempted = 0;
  for (let index = 0; index < updates.length; index += UPDATE_CONCURRENCY) {
    const chunk = updates.slice(index, index + UPDATE_CONCURRENCY);
    const results = await Promise.all(chunk.map(row => updatePatientAcquiredAt(locationId, row)));
    attempted += results.length;
    matched += results.reduce((sum, result) => sum + result.matched, 0);
  }

  const { error: refreshError } = await supabase.rpc('refresh_analytics_views');
  if (refreshError) {
    throw new Error(`Backfill succeeded, but analytics refresh failed: ${refreshError.message}`);
  }

  console.log(JSON.stringify({
    mode: 'apply',
    files: SOURCE_FILES,
    attempted,
    matched,
    refreshed_analytics_views: true,
  }, null, 2));
}

async function updatePatientAcquiredAt(locationId, row) {
  const { data, error } = await supabase
    .from('patients')
    .update({ patient_acquired_at: row.patient_acquired_at })
    .eq('location_id', locationId)
    .eq('patient_code', row.patient_code)
    .select('id');

  if (error) {
    throw new Error(`Failed to update patient ${row.patient_code}: ${error.message}`);
  }

  return { matched: data?.length || 0 };
}

function sourceFilesFromArgs() {
  const files = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    const arg = process.argv[index];
    if (arg === '--file' && process.argv[index + 1]) {
      files.push(path.resolve(process.argv[index + 1]));
      index += 1;
    } else if (arg.startsWith('--file=')) {
      files.push(path.resolve(arg.slice('--file='.length)));
    }
  }

  return files.length ? files : DEFAULT_SOURCE_FILES;
}

async function getDefaultLocationId() {
  const { data, error } = await supabase
    .from('user_profiles')
    .select('location_id')
    .eq('role', 'super_admin')
    .limit(1)
    .single();

  if (error) {
    throw new Error(`Could not resolve default location: ${error.message}`);
  }

  return data.location_id;
}

function assertEnv() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  }
}

function text(value) {
  return String(value ?? '').trim();
}

function normalizeDate(value) {
  const raw = text(value);
  if (!raw) return null;

  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return raw;

  const [, day, month, year, hour = '00', minute = '00', second = '00'] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${hour.padStart(2, '0')}:${minute}:${second}+00:00`;
}
