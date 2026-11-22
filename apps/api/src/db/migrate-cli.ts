import { Pool } from 'pg';
import { defaultMigrationsDir, runMigrations } from './migrate';

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const dir = defaultMigrationsDir();
    const r = await runMigrations(pool, { dir, log: (m) => console.log(m) });
    console.log(`migrations: ${r.applied.length} applied, ${r.alreadyApplied.length} already applied (${dir})`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
