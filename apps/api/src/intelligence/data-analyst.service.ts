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

    await this.tasksService.updateStatus(task.id, 'failed', {
      error: 'LTV requires verified customer payment history and a defined projection model; neither is connected yet.',
      completedAt: new Date().toISOString(),
    });
    return { taskId: task.id, status: 'not_available', message: 'No verified customer finance history is connected.' };
  }
}
