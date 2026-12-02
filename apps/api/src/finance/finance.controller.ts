import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';

interface PdfResponse { set(headers: Record<string, string>): void; end(body: Buffer): void }
import { FinanceService, CreateInvoicePayload, CreateQuotePayload } from './finance.service';
import { PayfastItnService } from './payfast-itn.service';
import { HubDraftProposal, TeamHubClient, teamHubConfigured } from './team-hub.client';

@Controller('finance')
export class FinanceController {
  constructor(
    private readonly financeService: FinanceService,
    private readonly payfastItnService: PayfastItnService,
    private readonly teamHub: TeamHubClient,
  ) {}

  /** Once the Team Hub is connected it owns quotes, invoices and payments; SAXI-OS must not keep a second set. */
  private requireLocalLedger(): void {
    if (teamHubConfigured()) {
      throw new ConflictException('Quotes, invoices and payments are kept in the Team Hub. Save a draft proposal with POST /finance/hub/proposals; the founder issues it in the hub.');
    }
  }

  @Post('invoices')
  createInvoice(@Body() body: CreateInvoicePayload) {
    this.requireLocalLedger();
    return this.financeService.createInvoiceTask(body, 'owner');
  }

  @Post('quotes')
  createQuote(@Body() body: CreateQuotePayload) {
    this.requireLocalLedger();
    return this.financeService.createQuoteTask(body, 'owner');
  }

  @Post('payments')
  recordPayment(@Body() body: Parameters<FinanceService['recordPayment']>[0]) {
    this.requireLocalLedger();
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

  @Get('invoices')
  listInvoices(@Query('status') status?: string, @Query('limit') limit?: string) {
    return this.financeService.listDocuments('invoice', status, limit ? Number(limit) : undefined);
  }

  @Get('invoices/:id')
  getInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.financeService.getDocument('invoice', id);
  }

  @Get('invoices/:id/pdf')
  async invoicePdf(@Param('id', ParseUUIDPipe) id: string, @Res() res: PdfResponse) {
    this.sendPdf(res, await this.financeService.renderPdf('invoice', id));
  }

  /** Emails the invoice PDF to the customer (or `to`). Reports only what the SMTP server accepted. */
  @Post('invoices/:id/email')
  @HttpCode(200)
  emailInvoice(@Param('id', ParseUUIDPipe) id: string, @Body() body: { to?: string; message?: string } = {}) {
    return this.financeService.emailDocument('invoice', id, body ?? {}, 'owner');
  }

  @Get('quotes')
  listQuotes(@Query('status') status?: string, @Query('limit') limit?: string) {
    return this.financeService.listDocuments('quote', status, limit ? Number(limit) : undefined);
  }

  @Get('quotes/:id')
  getQuote(@Param('id', ParseUUIDPipe) id: string) {
    return this.financeService.getDocument('quote', id);
  }

  @Get('quotes/:id/pdf')
  async quotePdf(@Param('id', ParseUUIDPipe) id: string, @Res() res: PdfResponse) {
    this.sendPdf(res, await this.financeService.renderPdf('quote', id));
  }

  /** Emails the quotation PDF to the customer (or `to`). */
  @Post('quotes/:id/email')
  @HttpCode(200)
  emailQuote(@Param('id', ParseUUIDPipe) id: string, @Body() body: { to?: string; message?: string } = {}) {
    return this.financeService.emailDocument('quote', id, body ?? {}, 'owner');
  }

  private sendPdf(res: PdfResponse, { filename, pdf }: { filename: string; pdf: Buffer }) {
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Content-Length': String(pdf.length),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(pdf);
  }

  // ---- Team Hub (system of record for money): read, and save drafts for the founder ----

  @Get('hub/clients')
  hubClients() {
    return this.teamHub.clients();
  }

  @Get('hub/quotations')
  hubQuotations() {
    return this.teamHub.quotations();
  }

  @Get('hub/invoices')
  hubInvoices() {
    return this.teamHub.invoices();
  }

  @Get('hub/enquiries')
  hubEnquiries() {
    return this.teamHub.enquiries();
  }

  @Post('hub/proposals')
  hubDraftProposal(@Body() body: HubDraftProposal) {
    if (!body || !Number.isInteger(body.client_id) || typeof body.title !== 'string' || body.title.trim().length < 2) {
      throw new BadRequestException('client_id (number) and title are required');
    }
    return this.teamHub.draftProposal(body);
  }

  @Get('forecast')
  forecast(@Query('period') period?: string) {
    return this.financeService.generateForecast(period ?? 'Q3-2026');
  }
}
