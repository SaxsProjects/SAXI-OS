import { Body, Controller, Post } from '@nestjs/common';
import { SalesService, LeadInput } from './sales.service';
import { BusinessAnalystService, RequirementsInterviewInput } from './business-analyst.service';
import { CreateQuotePayload } from '../finance/finance.service';

@Controller('sales')
export class SalesController {
  constructor(
    private readonly salesService: SalesService,
    private readonly baService: BusinessAnalystService,
  ) {}

  @Post('leads')
  handleLead(@Body() body: LeadInput) {
    return this.salesService.handleLead(body);
  }

  @Post('interview')
  processInterview(@Body() body: RequirementsInterviewInput) {
    return this.baService.processRequirementsInterview(body, 'customer');
  }

  @Post('quotes')
  createQuote(@Body() body: CreateQuotePayload) {
    return this.salesService.createQuotation(body);
  }
}
