/**
 * Real-Postgres integration test for task claiming/leases. Skipped unless
 * INTEGRATION_DATABASE_URL points at a database initialised with infra/postgres/init.sql.
 */
import { Pool } from 'pg';
import { PostgresTasksRepository } from './postgres-tasks.repository';

const url = process.env.INTEGRATION_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('PostgresTasksRepository against real Postgres', () => {
  let repo: PostgresTasksRepository;
  let pool: Pool;
  const type = `it_${Date.now().toString(36)}`;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.TASK_LEASE_MS = '5000';
    repo = new PostgresTasksRepository();
    pool = new Pool({ connectionString: url, max: 2 });
    // Isolate from any other queued finance tasks in this database.
    await pool.query(`UPDATE agents.tasks SET status = 'cancelled' WHERE agent_key = 'finance' AND status IN ('queued','running')`);
  });

  afterAll(async () => {
    delete process.env.DATABASE_URL;
    delete process.env.TASK_LEASE_MS;
    await pool.end();
    await (repo as unknown as { pool: Pool }).pool.end();
  });

  it('two concurrent claims never receive the same task (FOR UPDATE SKIP LOCKED) and both get a real lease', async () => {
    const a = await repo.create({ agentKey: 'finance', type, payload: {}, requestedBy: 'it' });
    const b = await repo.create({ agentKey: 'finance', type, payload: {}, requestedBy: 'it' });
    await pool.query(`UPDATE agents.tasks SET status = 'queued' WHERE id = ANY($1)`, [[a.id, b.id]]);

    const [c1, c2] = await Promise.all([repo.claimNext('finance'), repo.claimNext('finance')]);
    expect(c1 && c2).toBeTruthy();
    expect(c1!.id).not.toBe(c2!.id);
    expect(new Set([c1!.id, c2!.id])).toEqual(new Set([a.id, b.id]));
    for (const c of [c1!, c2!]) {
      expect(c.status).toBe('running');
      expect(c.lockedBy).toBeTruthy();
      expect(new Date(c.lockedUntil!).getTime()).toBeGreaterThan(Date.now());
      expect(c.attemptCount).toBe(1);
    }
    expect(await repo.claimNext('finance')).toBeNull();
  });

  it('a task whose lease expired (crashed worker) is reclaimable and its attempt count increments', async () => {
    const t = await repo.create({ agentKey: 'finance', type, payload: {}, requestedBy: 'it' });
    await pool.query(`UPDATE agents.tasks SET status = 'queued' WHERE id = $1`, [t.id]);
    const first = await repo.claimNext('finance');
    expect(first!.id).toBe(t.id);

    await pool.query(`UPDATE agents.tasks SET locked_until = now() - interval '1 second' WHERE id = $1`, [t.id]);
    const second = await repo.claimNext('finance');
    expect(second!.id).toBe(t.id);
    expect(second!.attemptCount).toBe(2);

    await pool.query(`UPDATE agents.tasks SET locked_until = now() - interval '1 second' WHERE id = $1`, [t.id]);
    expect(await repo.releaseExpiredLeases()).toBeGreaterThanOrEqual(1);
    expect((await repo.findById(t.id))!.status).toBe('queued');
  });
});
