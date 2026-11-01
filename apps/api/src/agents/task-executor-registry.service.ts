import { Injectable } from '@nestjs/common';
import { Task } from '@saxi-os/agent-contracts';

export type TaskExecutor = (task: Task) => Promise<Record<string, unknown>>;

/**
 * Lets domain modules (Finance, DevOps, etc.) register real work for a task
 * type without AgentsModule ever importing those domain modules directly —
 * each domain module already imports AgentsModule for TasksService, so it
 * registers its own executors into this shared instance on startup instead.
 */
@Injectable()
export class TaskExecutorRegistry {
  private readonly executors = new Map<string, TaskExecutor>();

  register(taskType: string, executor: TaskExecutor): void {
    this.executors.set(taskType, executor);
  }

  get(taskType: string): TaskExecutor | undefined {
    return this.executors.get(taskType);
  }
}
