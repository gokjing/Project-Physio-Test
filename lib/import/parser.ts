import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export interface ParsedData {
  columns: string[];
  rows: Record<string, string>[];
}

/**
 * Parses a CSV file buffer.
 */
export function parseCSV(buffer: Buffer): ParsedData {
  const csvString = buffer.toString('utf-8');
  const parsed = Papa.parse(csvString, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false, // Ingest everything as raw strings
  });

  const columns = (parsed.meta.fields || []).map(col => col.trim()).filter(Boolean);
  
  // Trim keys and values in all rows
  const rows = (parsed.data as any[]).map(row => {
    const cleanRow: Record<string, string> = {};
    for (const key of Object.keys(row)) {
      const cleanKey = key.trim();
      if (cleanKey) {
        cleanRow[cleanKey] = row[key] !== null && row[key] !== undefined ? String(row[key]).trim() : '';
      }
    }
    return cleanRow;
  });

  return { columns, rows };
}

/**
 * Parses an Excel (XLSX/XLS) file buffer.
 */
export function parseXLSX(buffer: Buffer): ParsedData {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { columns: [], rows: [] };
  }

  const worksheet = workbook.Sheets[sheetName];
  
  // Get raw headers from first row
  const headerRows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1 });
  const rawColumns = headerRows.length > 0 ? headerRows[0] : [];
  const columns = rawColumns.map(col => String(col).trim()).filter(Boolean);

  // Convert worksheet to JSON rows with default values as empty strings
  const rawRows = XLSX.utils.sheet_to_json<any>(worksheet, { defval: '' });
  
  // Trim keys and values
  const rows = rawRows.map(row => {
    const cleanRow: Record<string, string> = {};
    for (const key of Object.keys(row)) {
      const cleanKey = key.trim();
      if (cleanKey) {
        cleanRow[cleanKey] = row[key] !== null && row[key] !== undefined ? String(row[key]).trim() : '';
      }
    }
    return cleanRow;
  });

  return { columns, rows };
}

/**
 * Automatically detects the extension and parses the buffer.
 */
export function parseFile(buffer: Buffer, filename: string): ParsedData {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    return parseXLSX(buffer);
  }
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    return parseCSV(buffer);
  }
  throw new Error(`Unsupported file extension in filename: "${filename}". Only .csv, .txt, .xlsx, .xls are supported.`);
}
