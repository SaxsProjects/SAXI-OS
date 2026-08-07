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

    const report = {
      period,
      totalRevenue: 245000.0,
      mrr: 85000.0,
      arr: 1020000.0,
      activeProjectsCount: 14,
      currency: 'ZAR',
      generatedAt: new Date().toISOString(),
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: report,
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, report };
  }
}
