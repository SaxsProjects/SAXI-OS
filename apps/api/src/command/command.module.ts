import { Body, Controller, Module, Post } from '@nestjs/common';
import { HttpAiGatewayClient } from '@saxi-os/ai-gateway';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from '../finance/finance.module';
import { AI_GATEWAY, CommandService } from './command.service';

@Controller('director')
export class CommandController {
  constructor(private readonly commands: CommandService) {}

  /** Authenticated (global AuthGuard). Read-only intents run; approvals are only proposed. */
  @Post('command')
  command(@Body() body: { text?: string }) {
    return this.commands.handle(body?.text as string);
  }
}

@Module({
  imports: [DirectorModule, FinanceModule],
  controllers: [CommandController],
  providers: [CommandService, { provide: AI_GATEWAY, useFactory: () => new HttpAiGatewayClient() }],
})
export class CommandModule {}
