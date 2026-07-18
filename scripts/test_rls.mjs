import pg from 'pg';
import { getDbConfig } from './db_config.js';

const client = new pg.Client(getDbConfig());
await client.connect();

try {
  const tableCheck = await client.query(`
    SELECT 
      (SELECT to_regclass('public.therapists')) AS therapists_exists,
      (SELECT to_regclass('public.employees')) AS employees_exists,
      (SELECT to_regclass('public.employee_mapping')) AS employee_mapping_exists,
      (SELECT to_regclass('public.therapist_mapping')) AS therapist_mapping_exists
  `);
  console.log('Tables check:', tableCheck.rows[0]);

  if (tableCheck.rows[0].therapists_exists) {
    const therapists = await client.query('SELECT count(*) FROM public.therapists');
    console.log(`- public.therapists has ${therapists.rows[0].count} row(s)`);
  }
  if (tableCheck.rows[0].employees_exists) {
    const employees = await client.query('SELECT count(*) FROM public.employees');
    console.log(`- public.employees has ${employees.rows[0].count} row(s)`);
  }

} catch (e) {
  console.error('Error querying:', e.message);
} finally {
  await client.end();
}
