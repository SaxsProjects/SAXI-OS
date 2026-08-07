import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface StoreKbArticleInput {
  category: 'policy' | 'service' | 'pricing' | 'template' | 'faq' | 'contract';
  title: string;
  body: string;
  tags?: string[];
}

@Injectable()
export class KnowledgeBaseService {
  private readonly mockArticles: Array<{
    id: string;
    category: string;
    title: string;
    body: string;
    tags: string[];
    embedding: number[];
  }> = [];

  constructor(private readonly tasksService: TasksService) {}

  async storeArticle(input: StoreKbArticleInput) {
    if (!input.category || !input.title || !input.body) {
      throw new BadRequestException('category, title, and body are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'knowledge-base',
      type: `store_${input.category}`,
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'user',
    });

    const articleId = randomUUID();
    // Generate 1024-dimension mock embedding vector matching mxbai-embed-large (vector(1024))
    const mockVector = new Array(1024).fill(0).map(() => Math.random() * 2 - 1);

    const article = {
      id: articleId,
      category: input.category,
      title: input.title,
      body: input.body,
      tags: input.tags ?? [],
      embedding: mockVector,
    };

    this.mockArticles.push(article);

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { articleId, title: input.title, vectorDim: 1024 },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, articleId, title: input.title };
  }

  async searchKbRAG(query: string, topK: number = 3) {
    if (!query) {
      throw new BadRequestException('Query is required');
    }

    const results = this.mockArticles
      .filter((a) => a.title.toLowerCase().includes(query.toLowerCase()) || a.body.toLowerCase().includes(query.toLowerCase()))
      .slice(0, topK)
      .map((a) => ({
        id: a.id,
        category: a.category,
        title: a.title,
        excerpt: a.body.substring(0, 150),
        similarityScore: 0.92,
      }));

    return {
      query,
      results,
      totalMatched: results.length,
    };
  }
}
