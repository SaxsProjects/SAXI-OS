import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { KnowledgeBaseService, StoreKbArticleInput } from './knowledge-base.service';
import { AnalyticsService } from './analytics.service';
import { DataAnalystService } from './data-analyst.service';
import { AiTrainerService, DecisionFeedbackInput } from './ai-trainer.service';

@Controller('intelligence')
export class IntelligenceController {
  constructor(
    private readonly kbService: KnowledgeBaseService,
    private readonly analyticsService: AnalyticsService,
    private readonly dataAnalystService: DataAnalystService,
    private readonly aiTrainerService: AiTrainerService,
  ) {}

  @Post('kb/articles')
  storeArticle(@Body() body: StoreKbArticleInput) {
    return this.kbService.storeArticle(body);
  }

  @Get('kb/search')
  searchKb(@Query('q') q: string) {
    return this.kbService.searchKbRAG(q ?? '');
  }

  @Get('analytics/revenue')
  revenueReport(@Query('period') period?: string) {
    return this.analyticsService.generateRevenueReport(period ?? 'this_month');
  }

  @Get('analyst/ltv')
  calculateLtv(@Query('customerId') customerId: string) {
    return this.dataAnalystService.calculateLtv(customerId ?? 'default-cust');
  }

  @Post('trainer/learn')
  learnFromDecision(@Body() body: DecisionFeedbackInput) {
    return this.aiTrainerService.learnFromDecision(body);
  }
}
