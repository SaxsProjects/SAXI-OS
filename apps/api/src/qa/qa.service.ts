import { Injectable, BadRequestException } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';
import { TestingService } from './testing.service';

@Injectable()
export class QaService {
  constructor(
    private readonly tasksService: TasksService,
    private readonly testingService: TestingService,
  ) {}

  async verifyProject(projectId: string) {
    if (!projectId) {
      throw new BadRequestException('projectId is required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'qa',
      type: 'verify_requirements',
      payload: { projectId },
      projectId,
      requestedBy: 'devops',
    });

    const suites = await Promise.all([
      this.testingService.runTestSuite(projectId, 'unit'),
      this.testingService.runTestSuite(projectId, 'accessibility'),
      this.testingService.runTestSuite(projectId, 'performance'),
    ]);
    const failed = suites.some(result => result.status === 'failed');
    await this.tasksService.updateStatus(task.id, failed ? 'failed' : 'completed', {
      result: { status: failed ? 'not_verified' : 'pass', suites },
      error: failed ? 'QA cannot pass because one or more real test executors are unavailable.' : undefined,
      completedAt: new Date().toISOString(),
    });
    return {
      taskId: task.id,
      projectId,
      status: failed ? 'not_verified' : 'pass',
      suites,
    };
  }
}
