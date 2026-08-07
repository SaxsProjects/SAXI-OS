import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { IntelligenceController } from './intelligence.controller';
import { KnowledgeBaseService } from './knowledge-base.service';
import { AnalyticsService } from './analytics.service';
import { DataAnalystService } from './data-analyst.service';
import { AiTrainerService } from './ai-trainer.service';

@Module({
  imports: [AgentsModule, DirectorModule],
  controllers: [IntelligenceController],
  providers: [
    KnowledgeBaseService,
    AnalyticsService,
    DataAnalystService,
    AiTrainerService,
  ],
  exports: [
    KnowledgeBaseService,
    AnalyticsService,
    DataAnalystService,
    AiTrainerService,
  ],
})
export class IntelligenceModule {}
