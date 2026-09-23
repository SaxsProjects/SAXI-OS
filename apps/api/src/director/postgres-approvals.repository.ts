import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { Approval } from '@saxi-os/agent-contracts';
import { ApprovalsRepository, CreateApprovalInput } from './approvals.repository';

@Injectable()
export class PostgresApprovalsRepository implements ApprovalsRepository {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

  private map(row: any): Approval {
    return {
      id: row.id,
      taskId: row.task_id,
      agentKey: row.agent_key,
      title: row.title,
      summary: row.summary ?? null,
      payload: row.payload ?? {},
      status: row.status,
      decidedBy: row.decided_by ?? null,
      decidedAt: row.decided_at ? new Date(row.decided_at).toISOString() : null,
      decisionNote: row.decision_note ?? null,
      notifyChannel: row.notify_channel,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async create(input: CreateApprovalInput): Promise<Approval> {
    const result = await this.pool.query(
      `INSERT INTO agents.approvals (task_id, agent_key, title, summary, payload, notify_channel)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING *`,
      [input.taskId, input.agentKey, input.title, input.summary ?? null, JSON.stringify(input.payload ?? {}), input.notifyChannel ?? 'dashboard'],
    );
    return this.map(result.rows[0]);
  }

  async findById(id: string): Promise<Approval | null> {
    const result = await this.pool.query('SELECT * FROM agents.approvals WHERE id = $1 LIMIT 1', [id]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  async findByStatus(status: Approval['status']): Promise<Approval[]> {
    const result = await this.pool.query('SELECT * FROM agents.approvals WHERE status = $1 ORDER BY created_at ASC', [status]);
    return result.rows.map((row) => this.map(row));
  }

  async decide(id: string, status: 'approved' | 'rejected', note?: string): Promise<Approval> {
    const result = await this.pool.query(
      `UPDATE agents.approvals
       SET status = $2, decided_at = now(), decision_note = $3
       WHERE id = $1 AND status = 'pending'
       RETURNING *`,
      [id, status, note ?? null],
    );
    if (!result.rows[0]) throw new Error(`Approval ${id} not found or already decided`);
    return this.map(result.rows[0]);
  }
}
