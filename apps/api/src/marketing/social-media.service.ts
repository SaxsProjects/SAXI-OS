import { Injectable, BadRequestException } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';
import { BrandGuardianService } from './brand-guardian.service';

export interface PublishSocialInput {
  platform: 'facebook' | 'instagram' | 'linkedin' | 'tiktok' | 'youtube';
  content: string;
  mediaUrl?: string;
  scheduledAt?: string;
}

@Injectable()
export class SocialMediaService {
  constructor(
    private readonly tasksService: TasksService,
    private readonly directorService: DirectorService,
    private readonly brandGuardianService: BrandGuardianService,
  ) {}

  async publishPost(input: PublishSocialInput) {
    if (!input.platform || !input.content) {
      throw new BadRequestException('platform and content are required');
    }

    // 1. First run Brand Guardian audit
    const brandAudit = await this.brandGuardianService.auditContent({ content: input.content });
    if (!brandAudit.compliant) {
      throw new BadRequestException('Content failed Brand Guardian compliance check');
    }

    // 2. Create social media task
    const task = await this.tasksService.createTask({
      agentKey: 'social-media',
      type: `post_${input.platform}`,
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'marketing',
    });

    // 3. Every public social publish routes through Operations Director approval gate
    const approval = await this.directorService.requestApproval({
      taskId: task.id,
      agentKey: 'social-media',
      title: `Approve ${input.platform.toUpperCase()} Post Publish`,
      summary: `Social post on ${input.platform}: "${input.content.substring(0, 80)}..." requires owner approval before publishing.`,
      payload: input as unknown as Record<string, unknown>,
      notifyChannel: 'dashboard',
    });

    return { task, approval, brandAudit, status: 'needs_approval' };
  }
}
