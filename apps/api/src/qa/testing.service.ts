import { Injectable } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';

@Injectable()
export class TestingService {
  constructor(private readonly tasksService: TasksService) {}

  async runTestSuite(projectId: string, suiteType: 'unit' | 'integration' | 'accessibility' | 'performance' | 'security' | 'seo') {
    const task = await this.tasksService.createTask({
      agentKey: 'testing',
      type: `run_${suiteType}_tests`,
      payload: { projectId, suiteType },
      projectId,
      requestedBy: 'qa',
    });

    await this.tasksService.updateStatus(task.id, 'failed', {
      error: `No real ${suiteType} test executor is configured. SAXI-OS will not fabricate test results.`,
      completedAt: new Date().toISOString(),
    });
    return {
      taskId: task.id,
      status: 'failed',
      message: 'A real test runner is required before test results can be reported.',
    };
  }
}
