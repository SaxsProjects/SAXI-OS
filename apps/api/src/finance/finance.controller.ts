import { BadRequestException, Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { FinanceService, CreateInvoicePayload, CreateQuotePayload } from './finance.service';
import { PayfastItnService } from './payfast-itn.service';

@Controller('finance')
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly payfastItnService: PayfastItnService,
  ) {}

  @Post('invoices')
  createInvoice(@Body() body: CreateInvoicePayload) {
    return this.financeService.createInvoiceTask(body, 'owner');
  }

  @Post('quotes')
  createQuote(@Body() body: CreateQuotePayload) {
    return this.financeService.createQuoteTask(body, 'owner');
  }

  @Post('payments')
  recordPayment(@Body() body: Parameters<FinanceService['recordPayment']>[0]) {
    return this.financeService.recordPayment(body, 'owner');
  }

  /**
   * Public PayFast ITN endpoint (exempted in AuthGuard). Authenticity comes from
   * the ITN verification chain in PayfastItnService, not from a bearer token.
   */
  @Post('payfast/notify')
  @HttpCode(200)
  async payfastNotify(@Req() req: { rawBody?: Buffer; body?: Record<string, string>; ip?: string }) {
    const raw = req.rawBody?.toString('utf8') ?? new URLSearchParams(req.body ?? {}).toString();
    const outcome = await this.payfastItnService.handle(PayfastItnService.parseBody(raw), req.ip);
    if (!outcome.ok) throw new BadRequestException(outcome.reason);
    return outcome;
  }

  @Get('forecast')
  forecast(@Query('period') period?: string) {
    return this.financeService.generateForecast(period ?? 'Q3-2026');
  }
}
