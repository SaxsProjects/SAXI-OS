import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { FinanceRepository } from './finance.repository';
import { FinanceTaskExecutorsService } from './finance-task-executors.service';
import { PayfastItnService } from './payfast-itn.service';

@Module({
  imports: [AgentsModule, DirectorModule],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceRepository, FinanceTaskExecutorsService, PayfastItnService],
  exports: [FinanceService, FinanceRepository],
})
export class FinanceModule {}
