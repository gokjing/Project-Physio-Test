import pg from 'pg';
import { getDbConfig } from './db_config.js';

const client = new pg.Client(getDbConfig());
await client.connect();

try {
  console.log('--- Locations ---');
  const locations = await client.query('SELECT id, name FROM public.locations');
  console.log(locations.rows);

  console.log('\n--- User Profiles ---');
  const profiles = await client.query('SELECT id, location_id, role, full_name FROM public.user_profiles');
  console.log(profiles.rows);

  console.log('\n--- Employees ---');
  const employees = await client.query('SELECT id, location_id, employee_code, full_name, position, status, employee_status FROM public.employees');
  console.log(employees.rows);

  console.log('\n--- Employee Mapping ---');
  const mappings = await client.query('SELECT id, location_id, erp_employee_code, employee_id FROM public.employee_mapping');
  console.log(mappings.rows);

  console.log('\n--- mv_employee_performance Rows Count ---');
  const mvPerfCount = await client.query('SELECT count(*) FROM public.mv_employee_performance');
  console.log('Count:', mvPerfCount.rows[0].count);

  console.log('\n--- mv_employee_performance Distinct Employees ---');
  const mvPerfEmp = await client.query('SELECT DISTINCT employee_id, employee_name FROM public.mv_employee_performance');
  console.log(mvPerfEmp.rows);

  console.log('\n--- Appointments Distinct Employees ---');
  const apptEmp = await client.query('SELECT DISTINCT employee_id FROM public.appointments');
  console.log(apptEmp.rows);

} catch (e) {
  console.error('Error querying:', e.message);
} finally {
  await client.end();
}
