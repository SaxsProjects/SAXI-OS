import { Injectable } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly tasksService: TasksService) {}

  async generateRevenueReport(period: string = 'this_month') {
    const task = await this.tasksService.createTask({
      agentKey: 'analytics',
      type: 'report_revenue',
      payload: { period },
      requestedBy: 'system',
    });

    await this.tasksService.updateStatus(task.id, 'failed', {
      error: 'Revenue reporting requires real persisted finance data and is not yet wired to the commerce ledger.',
      completedAt: new Date().toISOString(),
    });
    return { taskId: task.id, status: 'not_available', message: 'No verified finance dataset is connected.' };
  }
}
