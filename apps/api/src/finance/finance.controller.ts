import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { FinanceService, CreateInvoicePayload, CreateQuotePayload } from './finance.service';

@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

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

  @Get('forecast')
  forecast(@Query('period') period?: string) {
    return this.financeService.generateForecast(period ?? 'Q3-2026');
  }
}
