import { Injectable } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';

@Injectable()
export class DataAnalystService {
  constructor(private readonly tasksService: TasksService) {}

  async calculateLtv(customerId: string) {
    const task = await this.tasksService.createTask({
      agentKey: 'data-analyst',
      type: 'calculate_ltv',
      payload: { customerId },
      requestedBy: 'analytics',
    });

    const ltvReport = {
      customerId,
      historicalSpend: 120000.0,
      projectedLtv: 360000.0,
      churnRisk: 'low',
      currency: 'ZAR',
      calculatedAt: new Date().toISOString(),
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: ltvReport,
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, ltvReport };
  }
}
