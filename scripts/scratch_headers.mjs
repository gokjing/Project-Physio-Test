import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';

const SOURCE_DIR = 'source_data/historical_data';

async function checkHeaders() {
  console.log('--- CSV Column Headers ---');
  const files = fs.readdirSync(SOURCE_DIR);
  for (const file of files) {
    if (file.endsWith('.csv')) {
      const filePath = path.join(SOURCE_DIR, file);
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = Papa.parse(content, { preview: 1 }); // only parse first row
      console.log(`\nFile: ${file}`);
      console.log(`Headers:`, parsed.data[0]);
    }
  }
}

checkHeaders();
