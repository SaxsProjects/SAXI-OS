import { Injectable, BadRequestException } from '@nestjs/common';
import { Pool } from 'pg';
import { AiGatewayClient, HttpAiGatewayClient } from '@saxi-os/ai-gateway';
import { TasksService } from '../agents/tasks.service';

export interface StoreKbArticleInput {
  category: 'policy' | 'service' | 'pricing' | 'template' | 'faq' | 'contract';
  title: string;
  body: string;
  tags?: string[];
}

interface MemoryArticle {
  id: string;
  category: string;
  title: string;
  body: string;
  tags: string[];
  embedding: number[] | null;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

@Injectable()
export class KnowledgeBaseService {
  private readonly pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }) : null;
  private readonly memoryArticles: MemoryArticle[] = [];
  private readonly aiGateway: AiGatewayClient = new HttpAiGatewayClient();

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

    const articleId = this.pool ? await this.insertArticlePostgres(input) : this.insertArticleMemory(input);

    let embeddingStatus: 'stored' | 'unavailable' = 'unavailable';
    let embeddingError: string | undefined;
    try {
      const embedded = await this.aiGateway.embed(`${input.title}\n\n${input.body}`);
      if (this.pool) {
        await this.storeEmbeddingPostgres(articleId, input.body, embedded.embedding);
      } else {
        const article = this.memoryArticles.find((a) => a.id === articleId);
        if (article) article.embedding = embedded.embedding;
      }
      embeddingStatus = 'stored';
    } catch (error) {
      embeddingError = error instanceof Error ? error.message : 'embedding generation failed';
    }

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { articleId, title: input.title, embeddingStatus, embeddingError },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, articleId, title: input.title, embeddingStatus };
  }

  async searchKbRAG(query: string, topK: number = 3) {
    if (!query) {
      throw new BadRequestException('Query is required');
    }

    let queryEmbedding: number[] | null = null;
    try {
      queryEmbedding = (await this.aiGateway.embed(query)).embedding;
    } catch {
      queryEmbedding = null;
    }

    if (queryEmbedding) {
      const semantic = this.pool
        ? await this.semanticSearchPostgres(queryEmbedding, topK)
        : this.semanticSearchMemory(queryEmbedding, topK);
      if (semantic.length > 0) {
        return { query, results: semantic, totalMatched: semantic.length, method: 'semantic' as const };
      }
    }

    const keyword = this.pool ? await this.keywordSearchPostgres(query, topK) : this.keywordSearchMemory(query, topK);
    return { query, results: keyword, totalMatched: keyword.length, method: 'keyword_fallback' as const };
  }

  private insertArticleMemory(input: StoreKbArticleInput): string {
    const id = `kb-${this.memoryArticles.length + 1}-${Date.now()}`;
    this.memoryArticles.push({ id, category: input.category, title: input.title, body: input.body, tags: input.tags ?? [], embedding: null });
    return id;
  }

  private async insertArticlePostgres(input: StoreKbArticleInput): Promise<string> {
    const result = await this.pool!.query(
      `INSERT INTO knowledge.kb_articles (category, title, body, tags) VALUES ($1, $2, $3, $4::jsonb) RETURNING id`,
      [input.category, input.title, input.body, JSON.stringify(input.tags ?? [])],
    );
    return result.rows[0].id as string;
  }

  private async storeEmbeddingPostgres(kbArticleId: string, content: string, embedding: number[]): Promise<void> {
    await this.pool!.query(
      `INSERT INTO knowledge.embeddings (kb_article_id, content, embedding) VALUES ($1, $2, $3::vector)`,
      [kbArticleId, content, `[${embedding.join(',')}]`],
    );
  }

  private semanticSearchMemory(queryEmbedding: number[], topK: number) {
    return this.memoryArticles
      .filter((a) => a.embedding)
      .map((a) => ({ article: a, similarityScore: cosineSimilarity(queryEmbedding, a.embedding as number[]) }))
      .sort((a, b) => b.similarityScore - a.similarityScore)
      .slice(0, topK)
      .map(({ article, similarityScore }) => ({
        id: article.id,
        category: article.category,
        title: article.title,
        excerpt: article.body.substring(0, 150),
        similarityScore,
      }));
  }

  private async semanticSearchPostgres(queryEmbedding: number[], topK: number) {
    const result = await this.pool!.query(
      `SELECT ka.id, ka.category, ka.title, ka.body, 1 - (e.embedding <=> $1::vector) AS similarity
       FROM knowledge.embeddings e
       JOIN knowledge.kb_articles ka ON ka.id = e.kb_article_id
       ORDER BY e.embedding <=> $1::vector
       LIMIT $2`,
      [`[${queryEmbedding.join(',')}]`, topK],
    );
    return result.rows.map((row) => ({
      id: row.id,
      category: row.category,
      title: row.title,
      excerpt: String(row.body).substring(0, 150),
      similarityScore: Number(row.similarity),
    }));
  }

  private keywordSearchMemory(query: string, topK: number) {
    const q = query.toLowerCase();
    return this.memoryArticles
      .filter((a) => a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q))
      .slice(0, topK)
      .map((a) => ({ id: a.id, category: a.category, title: a.title, excerpt: a.body.substring(0, 150) }));
  }

  private async keywordSearchPostgres(query: string, topK: number) {
    const result = await this.pool!.query(
      `SELECT id, category, title, body FROM knowledge.kb_articles
       WHERE title ILIKE $1 OR body ILIKE $1
       ORDER BY updated_at DESC
       LIMIT $2`,
      [`%${query}%`, topK],
    );
    return result.rows.map((row) => ({
      id: row.id,
      category: row.category,
      title: row.title,
      excerpt: String(row.body).substring(0, 150),
    }));
  }
}
