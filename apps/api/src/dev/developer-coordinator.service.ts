import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface CreateBriefInput {
  projectId: string;
  featureTitle: string;
  userStories: string[];
  targetFiles?: string[];
}

@Injectable()
export class DeveloperCoordinatorService {
  constructor(private readonly tasksService: TasksService) {}

  async createDevelopmentBrief(input: CreateBriefInput, requestedBy: string) {
    if (!input.projectId || !input.featureTitle || !input.userStories?.length) {
      throw new BadRequestException('projectId, featureTitle, and userStories are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'developer-coordinator',
      type: 'create_development_brief',
      payload: input as unknown as Record<string, unknown>,
      projectId: input.projectId,
      requestedBy,
    });

    const briefId = randomUUID();
    const brief = {
      id: briefId,
      projectId: input.projectId,
      title: input.featureTitle,
      userStories: input.userStories,
      targetFiles: input.targetFiles ?? ['apps/web/app/page.tsx', 'apps/api/src/main.ts'],
      instructions: `Implement ${input.featureTitle} adhering to TDD, TypeScript strict mode, and responsive layout standards.`,
      createdAt: new Date().toISOString(),
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { brief },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, brief };
  }

  async sendSpecToClaudeCode(briefId: string, projectId: string) {
    if (!briefId || !projectId) {
      throw new BadRequestException('briefId and projectId are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'developer-coordinator',
      type: 'send_spec_to_claude_code',
      payload: { briefId, projectId },
      projectId,
      requestedBy: 'system',
    });

    const promptPackage = {
      briefId,
      prompt: `Task for Claude Code: Execute implementation of brief ${briefId} for project ${projectId}. Maintain spec compliance and test coverage.`,
      status: 'dispatched',
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: promptPackage,
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, promptPackage };
  }
}
