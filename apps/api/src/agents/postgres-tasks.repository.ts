import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { AgentKey, Task, TaskStatus } from '@saxi-os/agent-contracts';
import { CreateTaskInput, TasksRepository } from './tasks.repository';

@Injectable()
export class PostgresTasksRepository implements TasksRepository {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

  private map(row: any): Task {
    return {
      id: row.id,
      agentKey: row.agent_key as AgentKey,
      projectId: row.project_id ?? null,
      type: row.type,
      payload: row.payload ?? {},
      status: row.status as TaskStatus,
      priority: Number(row.priority),
      result: row.result ?? null,
      error: row.error ?? null,
      requestedBy: row.requested_by,
      createdAt: new Date(row.created_at).toISOString(),
      startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
      completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
      attemptCount: Number(row.attempt_count ?? 0),
      lastAttemptAt: row.last_attempt_at ? new Date(row.last_attempt_at).toISOString() : null,
      lockedBy: row.locked_by ?? null,
      lockedUntil: row.locked_until ? new Date(row.locked_until).toISOString() : null,
    };
  }

  async create(input: CreateTaskInput): Promise<Task> {
    const result = await this.pool.query(
      `INSERT INTO agents.tasks (agent_key, project_id, type, payload, priority, requested_by)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6)
       RETURNING *`,
      [input.agentKey, input.projectId ?? null, input.type, JSON.stringify(input.payload ?? {}), input.priority ?? 5, input.requestedBy],
    );
    return this.map(result.rows[0]);
  }

  async findById(id: string): Promise<Task | null> {
    const result = await this.pool.query('SELECT * FROM agents.tasks WHERE id = $1 LIMIT 1', [id]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  async findByAgent(agentKey: AgentKey, status?: TaskStatus): Promise<Task[]> {
    const result = status
      ? await this.pool.query('SELECT * FROM agents.tasks WHERE agent_key = $1 AND status = $2 ORDER BY priority ASC, created_at ASC', [agentKey, status])
      : await this.pool.query('SELECT * FROM agents.tasks WHERE agent_key = $1 ORDER BY priority ASC, created_at ASC', [agentKey]);
    return result.rows.map((row) => this.map(row));
  }

  async claimNext(agentKey?: AgentKey): Promise<Task | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `SELECT * FROM agents.tasks
         WHERE (status = 'queued' OR (status = 'running' AND locked_until IS NOT NULL AND locked_until < now())) AND ($1::text IS NULL OR agent_key = $1)
         ORDER BY priority ASC, created_at ASC
         FOR UPDATE SKIP LOCKED LIMIT 1`,
        [agentKey ?? null],
      );
      if (!result.rows[0]) { await client.query('COMMIT'); return null; }
      const leaseMs = Math.max(5000, Number(process.env.TASK_LEASE_MS ?? 60000));
      const lockedUntil = new Date(Date.now() + leaseMs);
      const updated = await client.query(
        `UPDATE agents.tasks
         SET status = 'running',
             started_at = COALESCE(started_at, now()),
             locked_by = $2,
             locked_until = $3::timestamptz,
             attempt_count = attempt_count + 1,
             last_attempt_at = now()
         WHERE id = $1
         RETURNING *`,
        [result.rows[0].id, process.env.HOSTNAME ?? 'saxi-worker', lockedUntil.toISOString()],
      );
      await client.query('COMMIT');
      return this.map(updated.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async releaseExpiredLeases(): Promise<number> {
    const result = await this.pool.query(
      `UPDATE agents.tasks SET status = 'queued', locked_by = NULL, locked_until = NULL
       WHERE status = 'running' AND locked_until IS NOT NULL AND locked_until < now()`
    );
    return result.rowCount ?? 0;
  }

  async updateStatus(id: string, status: TaskStatus, patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>): Promise<Task> {
    const result = await this.pool.query(
      `UPDATE agents.tasks
       SET status = $2,
           result = COALESCE($3::jsonb, result),
           error = COALESCE($4, error),
           started_at = COALESCE($5::timestamptz, started_at),
           completed_at = COALESCE($6::timestamptz, completed_at)
       WHERE id = $1
       RETURNING *`,
      [id, status, patch?.result === undefined ? null : JSON.stringify(patch.result), patch?.error ?? null, patch?.startedAt ?? null, patch?.completedAt ?? null],
    );
    if (!result.rows[0]) throw new Error(`Task ${id} not found`);
    return this.map(result.rows[0]);
  }
}
