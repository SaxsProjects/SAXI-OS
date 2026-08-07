import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DevController } from './dev.controller';
import { DeveloperCoordinatorService } from './developer-coordinator.service';
import { CodeReviewService } from './code-review.service';

@Module({
  imports: [AgentsModule],
  controllers: [DevController],
  providers: [DeveloperCoordinatorService, CodeReviewService],
  exports: [DeveloperCoordinatorService, CodeReviewService],
})
export class DevModule {}
