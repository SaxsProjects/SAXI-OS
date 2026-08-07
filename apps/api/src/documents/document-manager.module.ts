import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DocumentManagerService } from './document-manager.service';

@Module({
  imports: [AgentsModule],
  providers: [DocumentManagerService],
  exports: [DocumentManagerService],
})
export class DocumentManagerModule {}
