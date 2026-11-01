import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AgentKey, Task } from '@saxi-os/agent-contracts';
import { TasksService } from './tasks.service';
import { TaskExecutorRegistry } from './task-executor-registry.service';

@Injectable()
export class TaskWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TaskWorkerService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    private readonly tasksService: TasksService,
    private readonly executorRegistry: TaskExecutorRegistry,
  ) {
    this.executorRegistry.register('health_check', async () => ({ verified: true, checkedAt: new Date().toISOString() }));
  }

  onModuleInit() {
    if (process.env.TASK_WORKER_ENABLED !== 'true') return;
    const interval = Math.max(1000, Number(process.env.TASK_WORKER_INTERVAL_MS ?? 3000));
    this.timer = setInterval(() => void this.tick(), interval);
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.tasksService.releaseExpiredLeases();
      const task = await this.tasksService.claimNext() as Task | null;
      if (!task) return;
      await this.execute(task);
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'Task worker failed');
    } finally {
      this.busy = false;
    }
  }

  private async execute(task: Task) {
    // The worker only acknowledges task types with an explicitly registered executor.
    // Unknown work is failed honestly rather than pretending it ran.
    const executor = this.executorRegistry.get(task.type);
    if (!executor) {
      await this.tasksService.updateStatus(task.id, 'failed', {
        error: `No executor registered for task type: ${task.type}`,
        completedAt: new Date().toISOString(),
      });
      return;
    }
    try {
      const result = await executor(task);
      await this.tasksService.updateStatus(task.id, 'completed', {
        result,
        completedAt: new Date().toISOString(),
      });
    } catch (error) {
      await this.tasksService.updateStatus(task.id, 'failed', {
        error: error instanceof Error ? error.message : 'Task execution failed',
        completedAt: new Date().toISOString(),
      });
    }
  }
}
