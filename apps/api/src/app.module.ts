import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { AgentsModule } from './agents/agents.module';
import { DirectorModule } from './director/director.module';
import { FinanceModule } from './finance/finance.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [AgentsModule, DirectorModule, FinanceModule, AuthModule],
  controllers: [HealthController],
})
export class AppModule {}


