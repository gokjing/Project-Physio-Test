import { getReferralPerformanceReport } from '../lib/crm/reports.js';

async function run() {
  try {
    console.log('Running getReferralPerformanceReport...');
    const result = await getReferralPerformanceReport('loc-demo-01');
    console.log('Success! Result totals:', result.totals);
  } catch (error) {
    console.error('CRASHED WITH ERROR:', error);
  }
}

run();
