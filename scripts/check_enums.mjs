import pg from 'pg';
import { getDbConfig } from './db_config.js';

const client = new pg.Client(getDbConfig());
await client.connect();
try {
  const res = await client.query("SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_enum.enumtypid = pg_type.oid WHERE typname = 'opportunity_stage'");
  console.log('Enums:', res.rows.map(r => r.enumlabel));
} catch (e) {
  console.error(e);
} finally {
  await client.end();
}
