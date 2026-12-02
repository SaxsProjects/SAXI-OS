/**
 * Real-Postgres tests for the migration runner. Skipped unless INTEGRATION_DATABASE_URL
 * points at a database initialised with infra/postgres/init.sql.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import { defaultBaselinePath, defaultMigrationsDir, runMigrations } from './migrate';

const url = process.env.INTEGRATION_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('runMigrations against real Postgres', () => {
  let pool: Pool;
  const sfx = Date.now().toString(36);
  const schema = `it_mig_${sfx}`;
  const table = `${schema}.schema_migrations`;

  const dirWith = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'saxi-mig-pg-'));
    for (const [n, s] of Object.entries(files)) writeFileSync(join(dir, n), s);
    return dir;
  };

  beforeAll(() => { pool = new Pool({ connectionString: url, max: 3 }); });
  afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await pool.end();
  });

  it('applies the real repo migrations on top of init.sql, and is a no-op the second time', async () => {
    const first = await runMigrations(pool);
    expect(first.applied.length + first.alreadyApplied.length).toBeGreaterThanOrEqual(1);
    const second = await runMigrations(pool);
    expect(second.applied).toEqual([]);
    const idx = await pool.query(`SELECT 1 FROM pg_indexes WHERE schemaname = 'commerce' AND indexname = 'payments_reconciled_reference_uq'`);
    expect(idx.rowCount).toBe(1);
  });

  it('applies new files in order and records them', async () => {
    const dir = dirWith({
      '0001_create.sql': `create table ${schema}.t (id int primary key);`,
      '0002_insert.sql': `insert into ${schema}.t values (1);`,
    });
    const r = await runMigrations(pool, { dir, table });
    expect(r.applied).toEqual(['0001_create.sql', '0002_insert.sql']);
    expect((await pool.query(`SELECT count(*)::int n FROM ${schema}.t`)).rows[0].n).toBe(1);
    expect((await runMigrations(pool, { dir, table })).applied).toEqual([]);
  });

  it('rolls back a failing migration entirely and does not record it', async () => {
    const dir = dirWith({
      '0001_create.sql': `create table ${schema}.t (id int primary key);`,
      '0002_insert.sql': `insert into ${schema}.t values (1);`,
      '0003_bad.sql': `insert into ${schema}.t values (2); select * from no_such_table;`,
    });
    await expect(runMigrations(pool, { dir, table })).rejects.toThrow(/0003_bad\.sql failed and was rolled back/);
    expect((await pool.query(`SELECT count(*)::int n FROM ${schema}.t`)).rows[0].n).toBe(1);
    expect((await pool.query(`SELECT 1 FROM ${table} WHERE version = '0003'`)).rowCount).toBe(0);
  });

  it('refuses to run when an applied migration was edited', async () => {
    const dir = dirWith({
      '0001_create.sql': `create table ${schema}.t (id int primary key); -- edited`,
      '0002_insert.sql': `insert into ${schema}.t values (1);`,
    });
    await expect(runMigrations(pool, { dir, table })).rejects.toThrow(/0001_create\.sql was modified after being applied/);
  });

  it('concurrent runners apply each migration exactly once (advisory lock)', async () => {
    const dir = dirWith({ '0001_create.sql': `create table ${schema}.c (id int primary key);` });
    const t2 = `${schema}.concurrent_migrations`;
    const results = await Promise.all([runMigrations(pool, { dir, table: t2 }), runMigrations(pool, { dir, table: t2 })]);
    expect(results.map((r) => r.applied.length).sort()).toEqual([0, 1]);
  });
});

describePg('runMigrations on an empty hosted database', () => {
  const name = `it_empty_${Date.now().toString(36)}`;
  let admin: Pool;
  let pool: Pool;

  beforeAll(async () => {
    admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE DATABASE ${name}`);
    const u = new URL(url as string);
    u.pathname = `/${name}`;
    pool = new Pool({ connectionString: u.toString(), max: 2 });
  });

  afterAll(async () => {
    await pool.end();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
  });

  it('applies the init.sql baseline first, then the migrations, and only once', async () => {
    const first = await runMigrations(pool, { baseline: defaultBaselinePath(), dir: defaultMigrationsDir() });
    expect(first.applied.length).toBeGreaterThan(0);
    const commerce = await pool.query("SELECT to_regnamespace('commerce') IS NOT NULL AS ok");
    expect(commerce.rows[0].ok).toBe(true);
    const rows = await pool.query("SELECT version FROM core.schema_migrations WHERE version = '0000'");
    expect(rows.rowCount).toBe(1);
    const second = await runMigrations(pool, { baseline: defaultBaselinePath(), dir: defaultMigrationsDir() });
    expect(second.applied).toEqual([]);
  });
});
