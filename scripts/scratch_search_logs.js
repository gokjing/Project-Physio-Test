import fs from 'fs';
import path from 'path';

const brainDir = 'C:\\Users\\thais\\.gemini\\antigravity\\brain';
const dirs = fs.readdirSync(brainDir);

dirs.forEach(dir => {
  const logPath = path.join(brainDir, dir, '.system_generated', 'logs', 'transcript.jsonl');
  if (fs.existsSync(logPath)) {
    const content = fs.readFileSync(logPath, 'utf8');
    const lines = content.split('\n');
    
    lines.forEach((line, idx) => {
      if (line.includes('postgres://') || line.includes('postgresql://') || line.includes('SUPABASE_DB_URL') || line.includes('DATABASE_URL')) {
        // Find if there is a password or connection string
        const match = line.match(/(postgres(ql)?:\/\/[^\s"'`]+)/);
        if (match) {
          console.log(`\nMatch in folder: ${dir} (Line ${idx + 1}):`);
          console.log(match[1]);
        }
      }
    });
  }
});
