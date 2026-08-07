import { Injectable } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and } from 'drizzle-orm';
import { Task, TaskStatus } from '@saxi-os/agent-contracts';
import { CreateTaskInput, TasksRepository } from './tasks.repository';
import { tasks } from '../db/schema/agents';

@Injectable()
export class DrizzleTasksRepository implements TasksRepository {
  constructor(private readonly db: NodePgDatabase<Record<string, unknown>>) {}

  async create(input: CreateTaskInput): Promise<Task> {
    const [inserted] = await this.db
      .insert(tasks)
      .values({
        agentKey: input.agentKey,
        projectId: input.projectId ?? null,
        type: input.type,
        payload: input.payload ?? {},
        status: 'queued',
        priority: input.priority ?? 5,
        requestedBy: input.requestedBy,
      })
      .returning();

    return this.mapTask(inserted);
  }

  async findById(id: string): Promise<Task | null> {
    const [found] = await this.db.select().from(tasks).where(eq(tasks.id, id));
    return found ? this.mapTask(found) : null;
  }

  async findByAgent(agentKey: Task['agentKey'], status?: TaskStatus): Promise<Task[]> {
    const conditions = status
      ? and(eq(tasks.agentKey, agentKey), eq(tasks.status, status))
      : eq(tasks.agentKey, agentKey);
    const rows = await this.db.select().from(tasks).where(conditions);
    return rows.map((r) => this.mapTask(r));
  }

  async updateStatus(
    id: string,
    status: TaskStatus,
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task> {
    const [updated] = await this.db
      .update(tasks)
      .set({
        status,
        ...(patch?.result !== undefined && { result: patch.result }),
        ...(patch?.error !== undefined && { error: patch.error }),
        ...(patch?.startedAt !== undefined && { startedAt: patch.startedAt ? new Date(patch.startedAt) : null }),
        ...(patch?.completedAt !== undefined && { completedAt: patch.completedAt ? new Date(patch.completedAt) : null }),
      })
      .where(eq(tasks.id, id))
      .returning();

    if (!updated) {
      throw new Error(`Task ${id} not found`);
    }

    return this.mapTask(updated);
  }

  private mapTask(row: typeof tasks.$inferSelect): Task {
    return {
      id: row.id,
      agentKey: row.agentKey as Task['agentKey'],
      projectId: row.projectId,
      type: row.type,
      payload: (row.payload as Record<string, unknown>) ?? {},
      status: row.status as TaskStatus,
      priority: row.priority,
      result: (row.result as Record<string, unknown>) ?? null,
      error: row.error,
      requestedBy: row.requestedBy,
      createdAt: row.createdAt.toISOString(),
      startedAt: row.startedAt?.toISOString() ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }
}
