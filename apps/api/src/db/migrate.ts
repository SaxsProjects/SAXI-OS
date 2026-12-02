import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';

/**
 * Minimal forward-only SQL migration runner.
 *
 * - `infra/postgres/init.sql` is the frozen baseline. The Postgres image applies it locally; on a hosted, empty
 *   database (Neon, Render) the runner applies it first and records it as version `0000`.
 * - Every schema change after 2026-11-22 goes in `infra/postgres/migrations/NNNN_name.sql`.
 * - Each file runs in its own transaction and is recorded in `core.schema_migrations`
 *   with a SHA-256 checksum; editing an already-applied file is detected and refused.
 * - A Postgres advisory lock serialises concurrent runners (e.g. several API replicas).
 */

const LOCK_KEY = 7_412_026; // arbitrary, stable advisory-lock id for SAXI-OS migrations
const FILE_PATTERN = /^(\d{4})_[a-z0-9_]+\.sql$/;

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
}

export function defaultMigrationsDir(): string {
  if (process.env.MIGRATIONS_DIR) return resolve(process.env.MIGRATIONS_DIR);
  // dist/db (built) or src/db (ts-jest) -> repo root -> infra/postgres/migrations
  return resolve(__dirname, '..', '..', '..', '..', 'infra', 'postgres', 'migrations');
}

export function listMigrations(dir: string): Array<{ version: string; file: string; sql: string; checksum: string }> {
  if (!existsSync(dir)) throw new Error(`Migrations directory not found: ${dir}`);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const bad = files.filter((f) => !FILE_PATTERN.test(f));
  if (bad.length) throw new Error(`Invalid migration file name(s): ${bad.join(', ')} (expected NNNN_snake_case.sql)`);
  const seen = new Set<string>();
  return files.map((file) => {
    const version = file.slice(0, 4);
    if (seen.has(version)) throw new Error(`Duplicate migration version ${version}`);
    seen.add(version);
    // Normalise line endings so a CRLF checkout doesn't look like an edited migration.
    const sql = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    return { version, file, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  });
}

export interface RunOptions {
  dir?: string;
  log?: (message: string) => void;
  /** Tracking table; overridable only so tests don't collide with real versions. */
  table?: string;
  /** Baseline SQL file applied first on an empty database. Defaults to infra/postgres/init.sql for real runs only. */
  baseline?: string | false;
}

export function defaultBaselinePath(): string {
  return resolve(defaultMigrationsDir(), '..', 'init.sql');
}

export async function runMigrations(pool: Pool, opts: RunOptions = {}): Promise<MigrationResult> {
  const dir = opts.dir ?? defaultMigrationsDir();
  const log = opts.log ?? (() => undefined);
  const table = opts.table ?? 'core.schema_migrations';
  if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`Invalid migrations table name: ${table}`);
  const migrations = listMigrations(dir);
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${table.split('.')[0]}`);
    await client.query(`CREATE TABLE IF NOT EXISTS ${table} (
      version text PRIMARY KEY,
      name text NOT NULL,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const baselinePath = opts.baseline ?? (opts.dir ? false : defaultBaselinePath());
    if (baselinePath) {
      const empty = await client.query<{ empty: boolean }>("SELECT to_regnamespace('commerce') IS NULL AS empty");
      const done = await client.query(`SELECT 1 FROM ${table} WHERE version = '0000'`);
      if (empty.rows[0]?.empty && done.rowCount === 0) {
        if (!existsSync(baselinePath)) throw new Error(`Baseline not found: ${baselinePath}`);
        const sql = readFileSync(baselinePath, 'utf8').replace(/\r\n/g, '\n');
        try {
          await client.query('BEGIN');
          await client.query(sql);
          await client.query(`INSERT INTO ${table} (version, name, checksum) VALUES ('0000', 'baseline init.sql', $1)`, [
            createHash('sha256').update(sql).digest('hex'),
          ]);
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw new Error(`Baseline init.sql failed and was rolled back: ${(err as Error).message}`);
        }
        log('applied baseline init.sql');
      }
    }
    const appliedRows = await client.query<{ version: string; name: string; checksum: string }>(`SELECT version, name, checksum FROM ${table}`);
    const applied = new Map(appliedRows.rows.map((r) => [r.version, r]));

    const result: MigrationResult = { applied: [], alreadyApplied: [] };
    for (const m of migrations) {
      const prior = applied.get(m.version);
      if (prior) {
        if (prior.checksum !== m.checksum) throw new Error(`Migration ${m.file} was modified after being applied (checksum mismatch). Add a new migration instead of editing an applied one.`);
        result.alreadyApplied.push(m.file);
        continue;
      }
      try {
        await client.query('BEGIN');
        await client.query(m.sql);
        await client.query(`INSERT INTO ${table} (version, name, checksum) VALUES ($1, $2, $3)`, [m.version, m.file, m.checksum]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw new Error(`Migration ${m.file} failed and was rolled back: ${(err as Error).message}`);
      }
      log(`applied ${m.file}`);
      result.applied.push(m.file);
    }
    return result;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined);
    client.release();
  }
}
