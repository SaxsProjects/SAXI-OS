import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { DevOpsController } from './devops.controller';
import { DevOpsService } from './devops.service';

@Module({
  imports: [AgentsModule, DirectorModule],
  controllers: [DevOpsController],
  providers: [DevOpsService],
  exports: [DevOpsService],
})
export class DevOpsModule {}
