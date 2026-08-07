import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { AgentsModule } from './agents/agents.module';
import { DirectorModule } from './director/director.module';

@Module({
  imports: [AgentsModule, DirectorModule],
  controllers: [HealthController],
})
export class AppModule {}
