import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { QaController } from './qa.controller';
import { QaService } from './qa.service';
import { TestingService } from './testing.service';

@Module({
  imports: [AgentsModule],
  controllers: [QaController],
  providers: [QaService, TestingService],
  exports: [QaService, TestingService],
})
export class QaModule {}
