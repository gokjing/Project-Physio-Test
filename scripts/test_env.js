console.log('Checking environment variables...');
console.log('SUPABASE_DB_URL exists:', !!process.env.SUPABASE_DB_URL);
console.log('DATABASE_URL exists:', !!process.env.DATABASE_URL);

console.log('\nAll process.env keys:');
console.log(Object.keys(process.env).filter(k => k.toLowerCase().includes('db') || k.toLowerCase().includes('url') || k.toLowerCase().includes('supabase') || k.toLowerCase().includes('postgres') || k.toLowerCase().includes('conn')));
