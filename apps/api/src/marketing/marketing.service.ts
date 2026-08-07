import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface CreatePostInput {
  title: string;
  topic: string;
  targetPlatform: string;
  targetAudience?: string;
}

@Injectable()
export class MarketingService {
  constructor(private readonly tasksService: TasksService) {}

  async createPost(input: CreatePostInput) {
    if (!input.title || !input.topic || !input.targetPlatform) {
      throw new BadRequestException('title, topic, and targetPlatform are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'marketing',
      type: 'create_post',
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'user',
    });

    const draftId = randomUUID();
    const draft = {
      id: draftId,
      title: input.title,
      platform: input.targetPlatform,
      headline: `🚀 Exciting news about ${input.topic}!`,
      body: `Here is why ${input.topic} matters for your business. Contact SAXS Projects today for tailored software solutions.`,
      hashtags: ['#SAXIPROJECTS', '#SoftwareEngineering', '#AI', '#SouthAfrica'],
      status: 'draft',
      createdAt: new Date().toISOString(),
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { draft },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, draft };
  }
}
