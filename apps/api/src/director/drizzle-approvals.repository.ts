import { Injectable } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { Approval } from '@saxi-os/agent-contracts';
import { ApprovalsRepository, CreateApprovalInput } from './approvals.repository';
import { approvals } from '../db/schema/agents';

@Injectable()
export class DrizzleApprovalsRepository implements ApprovalsRepository {
  constructor(private readonly db: NodePgDatabase<Record<string, unknown>>) {}

  async create(input: CreateApprovalInput): Promise<Approval> {
    const [inserted] = await this.db
      .insert(approvals)
      .values({
        taskId: input.taskId,
        agentKey: input.agentKey,
        title: input.title,
        summary: input.summary ?? null,
        payload: input.payload ?? {},
        status: 'pending',
        notifyChannel: input.notifyChannel ?? 'dashboard',
      })
      .returning();

    return this.mapApproval(inserted);
  }

  async findById(id: string): Promise<Approval | null> {
    const [found] = await this.db.select().from(approvals).where(eq(approvals.id, id));
    return found ? this.mapApproval(found) : null;
  }

  async findByStatus(status: Approval['status']): Promise<Approval[]> {
    const rows = await this.db.select().from(approvals).where(eq(approvals.status, status));
    return rows.map((r) => this.mapApproval(r));
  }

  async decide(id: string, status: 'approved' | 'rejected', note?: string): Promise<Approval> {
    const [updated] = await this.db
      .update(approvals)
      .set({
        status,
        decidedAt: new Date(),
        decisionNote: note ?? null,
      })
      .where(eq(approvals.id, id))
      .returning();

    if (!updated) {
      throw new Error(`Approval ${id} not found`);
    }

    return this.mapApproval(updated);
  }

  private mapApproval(row: typeof approvals.$inferSelect): Approval {
    return {
      id: row.id,
      taskId: row.taskId,
      agentKey: row.agentKey as Approval['agentKey'],
      title: row.title,
      summary: row.summary,
      payload: (row.payload as Record<string, unknown>) ?? {},
      status: row.status as Approval['status'],
      decidedBy: row.decidedBy,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      decisionNote: row.decisionNote,
      notifyChannel: row.notifyChannel as Approval['notifyChannel'],
      createdAt: row.createdAt.toISOString(),
    };
  }
}
