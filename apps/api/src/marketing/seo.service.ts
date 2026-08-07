import { Injectable } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';

@Injectable()
export class SeoService {
  constructor(private readonly tasksService: TasksService) {}

  async optimizePageSeo(url: string, targetKeywords: string[]) {
    const task = await this.tasksService.createTask({
      agentKey: 'seo',
      type: 'optimise_metadata',
      payload: { url, targetKeywords },
      requestedBy: 'system',
    });

    const seoRecommendation = {
      url,
      metaTitle: 'SAXI OS — AI-Powered Operating System for Business Automation',
      metaDescription: 'Automate sales, project delivery, finance, and marketing with SAXI OS by SAXS Projects.',
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'SAXI OS',
      },
      keywordDensityScore: 94,
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: seoRecommendation,
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, seoRecommendation };
  }
}
