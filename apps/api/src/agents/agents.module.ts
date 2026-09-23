import { Module } from '@nestjs/common';
import { AgentsController } from './agents.controller';
import { TasksService } from './tasks.service';
import { InMemoryTasksRepository } from './in-memory-tasks.repository';
import { PostgresTasksRepository } from './postgres-tasks.repository';
import { TASKS_REPOSITORY } from './tasks.repository';

@Module({
  controllers: [AgentsController],
  providers: [TasksService, { provide: TASKS_REPOSITORY, useClass: process.env.DATABASE_URL ? PostgresTasksRepository : InMemoryTasksRepository }],
  exports: [TasksService],
})
export class AgentsModule {}
