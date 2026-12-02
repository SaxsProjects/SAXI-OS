import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { FinanceRepository } from './finance.repository';
import { FinanceTaskExecutorsService } from './finance-task-executors.service';
import { PayfastItnService } from './payfast-itn.service';
import { FinancePdfService } from './finance-pdf.service';
import { TeamHubClient } from './team-hub.client';

@Module({
  imports: [AgentsModule, DirectorModule, AuditModule, NotificationsModule],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceRepository, FinanceTaskExecutorsService, PayfastItnService, FinancePdfService, TeamHubClient],
  exports: [FinanceService, FinanceRepository, TeamHubClient],
})
export class FinanceModule {}
