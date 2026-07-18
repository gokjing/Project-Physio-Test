import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { getDbConfig } from './db_config.js';

const { Client } = pg;

const dbConfig = getDbConfig();

const outputFilePath = path.resolve('types/supabase.ts');

async function main() {
  const client = new Client(dbConfig);
  try {
    console.log('Connecting to database to generate TypeScript types...');
    await client.connect();
    console.log('Connected!');

    // 1. Fetch all enums
    const enumsRes = await client.query(`
      SELECT t.typname as name, e.enumlabel as label
      FROM pg_type t 
      JOIN pg_enum e ON t.oid = e.enumtypid
      JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      ORDER BY t.typname, e.enumsortorder;
    `);

    const enums = {};
    enumsRes.rows.forEach(row => {
      if (!enums[row.name]) {
        enums[row.name] = [];
      }
      enums[row.name].push(row.label);
    });

    // 2. Fetch all columns of all public tables
    const columnsRes = await client.query(`
      SELECT 
        table_name, 
        column_name, 
        data_type, 
        is_nullable, 
        column_default,
        udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position;
    `);

    const tables = {};
    columnsRes.rows.forEach(row => {
      if (!tables[row.table_name]) {
        tables[row.table_name] = [];
      }
      tables[row.table_name].push(row);
    });

    // Generate TypeScript string
    let ts = `// Auto-generated Supabase types from database schema
// Generated at: ${new Date().toISOString()}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
`;

    for (const [tableName, cols] of Object.entries(tables)) {
      ts += `      ${tableName}: {\n`;
      
      // Row Type
      ts += `        Row: {\n`;
      cols.forEach(col => {
        const type = mapSqlTypeToTs(col.data_type, col.udt_name, enums);
        const nullable = col.is_nullable === 'YES' ? ' | null' : '';
        ts += `          ${col.column_name}: ${type}${nullable}\n`;
      });
      ts += `        }\n`;

      // Insert Type
      ts += `        Insert: {\n`;
      cols.forEach(col => {
        const type = mapSqlTypeToTs(col.data_type, col.udt_name, enums);
        const nullable = col.is_nullable === 'YES' ? ' | null' : '';
        const hasDefault = col.column_default !== null || col.column_name === 'id' || col.is_nullable === 'YES';
        const optional = hasDefault ? '?' : '';
        ts += `          ${col.column_name}${optional}: ${type}${nullable}\n`;
      });
      ts += `        }\n`;

      // Update Type
      ts += `        Update: {\n`;
      cols.forEach(col => {
        const type = mapSqlTypeToTs(col.data_type, col.udt_name, enums);
        const nullable = col.is_nullable === 'YES' ? ' | null' : '';
        ts += `          ${col.column_name}?: ${type}${nullable}\n`;
      });
      ts += `        }\n`;

      ts += `      }\n`;
    }

    ts += `    }\n`;
    ts += `    Views: {\n      [_ in never]: never\n    }\n`;
    ts += `    Functions: {\n      [_ in never]: never\n    }\n`;
    ts += `    Enums: {\n`;
    for (const [enumName, labels] of Object.entries(enums)) {
      ts += `      ${enumName}: ${labels.map(l => `'${l}'`).join(' | ')}\n`;
    }
    ts += `    }\n`;
    ts += `  }\n}\n`;

    fs.writeFileSync(outputFilePath, ts);
    console.log(`Successfully generated ${outputFilePath}`);

  } catch (err) {
    console.error('Error generating types:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

function mapSqlTypeToTs(sqlType, udtName, enums) {
  // If the UDT name matches an enum we found, use the enum labels
  if (enums[udtName]) {
    return `Database['public']['Enums']['${udtName}']`;
  }

  const s = sqlType.toLowerCase();
  if (s.includes('char') || s.includes('text') || s.includes('uuid') || s.includes('timestamp') || s.includes('date') || s.includes('time')) {
    return 'string';
  }
  if (s.includes('int') || s.includes('num') || s.includes('double') || s.includes('real') || s.includes('float')) {
    return 'number';
  }
  if (s.includes('bool')) {
    return 'boolean';
  }
  if (s.includes('json')) {
    return 'Json';
  }
  return 'any';
}

main();
