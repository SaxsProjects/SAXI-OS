import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorController } from './director.controller';
import { DirectorService } from './director.service';
import { InMemoryApprovalsRepository } from './in-memory-approvals.repository';
import { PostgresApprovalsRepository } from './postgres-approvals.repository';
import { APPROVALS_REPOSITORY } from './approvals.repository';

@Module({
  imports: [AgentsModule],
  controllers: [DirectorController],
  providers: [DirectorService, { provide: APPROVALS_REPOSITORY, useClass: process.env.DATABASE_URL ? PostgresApprovalsRepository : InMemoryApprovalsRepository }],
  exports: [DirectorService],
})
export class DirectorModule {}

