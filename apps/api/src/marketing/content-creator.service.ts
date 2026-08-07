import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface GenerateAssetInput {
  type: 'image' | 'flyer' | 'poster' | 'brochure' | 'thumbnail';
  prompt: string;
  dimensions?: string;
}

@Injectable()
export class ContentCreatorService {
  constructor(private readonly tasksService: TasksService) {}

  async generateAsset(input: GenerateAssetInput) {
    if (!input.type || !input.prompt) {
      throw new BadRequestException('type and prompt are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'content-creator',
      type: `generate_${input.type}`,
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'marketing',
    });

    const assetId = randomUUID();
    const assetUrl = `https://cdn.saxi.localhost/assets/${input.type}-${assetId}.png`;

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { assetId, type: input.type, assetUrl },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, assetId, type: input.type, assetUrl };
  }
}
