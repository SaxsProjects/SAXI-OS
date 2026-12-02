import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { AgentsModule } from './agents/agents.module';
import { DirectorModule } from './director/director.module';
import { FinanceModule } from './finance/finance.module';
import { CommandModule } from './command/command.module';
import { AuthModule } from './auth/auth.module';
import { SalesModule } from './sales/sales.module';
import { DocumentManagerModule } from './documents/document-manager.module';
import { CustomerPortalModule } from './portal/customer-portal.module';
import { DevModule } from './dev/dev.module';
import { QaModule } from './qa/qa.module';
import { DevOpsModule } from './devops/devops.module';
import { MarketingModule } from './marketing/marketing.module';
import { IntelligenceModule } from './intelligence/intelligence.module';
import { AuditModule } from './audit/audit.module';

@Module({
  imports: [
    AgentsModule,
    DirectorModule,
    FinanceModule,
    CommandModule,
    AuthModule,
    SalesModule,
    DocumentManagerModule,
    CustomerPortalModule,
    DevModule,
    QaModule,
    DevOpsModule,
    MarketingModule,
    IntelligenceModule,
    AuditModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}






