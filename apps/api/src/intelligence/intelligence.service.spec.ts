import { describe, beforeEach, it, expect } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';
import { IntelligenceModule } from './intelligence.module';
import { KnowledgeBaseService } from './knowledge-base.service';
import { AnalyticsService } from './analytics.service';
import { DataAnalystService } from './data-analyst.service';
import { AiTrainerService } from './ai-trainer.service';


describe('Intelligence Layer (KnowledgeBase, Analytics, DataAnalyst, AiTrainer)', () => {
  let kbService: KnowledgeBaseService;
  let analyticsService: AnalyticsService;
  let dataAnalystService: DataAnalystService;
  let aiTrainerService: AiTrainerService;
  let tasksService: TasksService;
  let directorService: DirectorService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DirectorModule, IntelligenceModule],
    }).compile();

    kbService = moduleRef.get(KnowledgeBaseService);
    analyticsService = moduleRef.get(AnalyticsService);
    dataAnalystService = moduleRef.get(DataAnalystService);
    aiTrainerService = moduleRef.get(AiTrainerService);
    tasksService = moduleRef.get(TasksService);
    directorService = moduleRef.get(DirectorService);
  });


  it('stores KB articles and executes semantic RAG search', async () => {
    const storeRes = await kbService.storeArticle({
      category: 'policy',
      title: 'SAXI OS Approval Policy',
      body: 'All invoices exceeding ZAR 5,000 require owner approval.',
      tags: ['policy', 'approval'],
    });

    expect(storeRes.articleId).toBeDefined();

    const searchRes = await kbService.searchKbRAG('Approval Policy');
    expect(searchRes.results.length).toBeGreaterThan(0);
    expect(searchRes.results[0].title).toBe('SAXI OS Approval Policy');
  });

  it('generates revenue analytics report', async () => {
    const res = await analyticsService.generateRevenueReport('Q3-2026');
    expect(res.report.period).toBe('Q3-2026');
    expect(res.report.totalRevenue).toBe(245000.0);
  });

  it('calculates customer lifetime value (LTV)', async () => {
    const res = await dataAnalystService.calculateLtv('cust-101');
    expect(res.ltvReport.customerId).toBe('cust-101');
    expect(res.ltvReport.projectedLtv).toBe(360000.0);
  });

  it('AI Trainer consumes owner decision feedback', async () => {
    const task = await tasksService.createTask({
      agentKey: 'finance',
      type: 'create_invoice',
      payload: { amount: 10000 },
      requestedBy: 'user',
    });

    const approval = await directorService.requestApproval({
      taskId: task.id,
      agentKey: 'finance',
      title: 'Test Invoice Approval',
      notifyChannel: 'dashboard',
    });

    const res = await aiTrainerService.learnFromDecision({
      approvalId: approval.id,
      decision: 'approved',
      note: 'Standard pricing approved',
    });

    expect(res.adjustment.targetAgent).toBe('finance');
    expect(res.adjustment.feedbackType).toBe('approved');
  });


  it('validates input params', async () => {
    await expect(kbService.storeArticle({ category: 'policy', title: '', body: '' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
