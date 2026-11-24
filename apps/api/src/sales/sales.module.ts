import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from '../finance/finance.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { BusinessAnalystService } from './business-analyst.service';

@Module({
  imports: [AgentsModule, DirectorModule, FinanceModule, NotificationsModule],
  controllers: [SalesController],
  providers: [SalesService, BusinessAnalystService],
  exports: [SalesService, BusinessAnalystService],
})
export class SalesModule {}
