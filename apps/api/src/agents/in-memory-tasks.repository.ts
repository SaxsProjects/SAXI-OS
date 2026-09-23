import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Task } from '@saxi-os/agent-contracts';
import { CreateTaskInput, TasksRepository } from './tasks.repository';

@Injectable()
export class InMemoryTasksRepository implements TasksRepository {
  private readonly tasks = new Map<string, Task>();

  async create(input: CreateTaskInput): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      id: randomUUID(),
      agentKey: input.agentKey,
      projectId: input.projectId ?? null,
      type: input.type,
      payload: input.payload ?? {},
      status: 'queued',
      priority: input.priority ?? 5,
      result: null,
      error: null,
      requestedBy: input.requestedBy,
      createdAt: now,
      startedAt: null,
      completedAt: null,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async findById(id: string): Promise<Task | null> {
    return this.tasks.get(id) ?? null;
  }

  async findByAgent(agentKey: Task['agentKey'], status?: Task['status']): Promise<Task[]> {
    return [...this.tasks.values()].filter(
      (t) => t.agentKey === agentKey && (status ? t.status === status : true),
    );
  }

  async claimNext(agentKey?: Task['agentKey']): Promise<Task | null> {
    const task = [...this.tasks.values()].filter(t => t.status === 'queued' && (!agentKey || t.agentKey === agentKey)).sort((a,b) => a.priority-b.priority || a.createdAt.localeCompare(b.createdAt))[0];
    if (!task) return null;
    const updated = { ...task, status: 'running' as const, startedAt: new Date().toISOString() };
    this.tasks.set(updated.id, updated);
    return updated;
  }

  async releaseExpiredLeases(): Promise<number> { return 0; }

  async updateStatus(
    id: string,
    status: Task['status'],
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task> {
    const existing = this.tasks.get(id);
    if (!existing) {
      throw new Error(`Task ${id} not found`);
    }
    const updated: Task = { ...existing, status, ...patch };
    this.tasks.set(id, updated);
    return updated;
  }
}
