import { Injectable, BadRequestException, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DirectorService } from '../director/director.service';
import { TasksService } from '../agents/tasks.service';
import { FinanceDocument, FinanceRepository } from './finance.repository';
import { FinancePdfService } from './finance-pdf.service';
import { EmailService } from '../notifications/email.service';
import { AuditService } from '../audit/audit.service';

const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];
const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

export interface CreateInvoicePayload {
  projectId: string; customerId?: string; quoteId?: string; invoiceNumber: string;
  type: 'deposit' | 'milestone' | 'final'; subtotal: number; tax: number; total: number;
  lineItems?: Array<{ description: string; amount: number }>; dueDate?: string;
}
export interface CreateQuotePayload {
  projectId: string; customerId: string; quoteNumber: string; subtotal: number; tax: number; total: number;
  lineItems?: Array<{ description: string; amount: number }>; validUntil?: string;
}
export interface RecordPaymentPayload {
  invoiceId: string; amount: number; paymentMethod: 'eft' | 'payfast' | 'yoco' | 'ozow' | 'cash';
  transactionReference: string; customerPhone?: string;
}

const MANUAL_PAYMENT_METHODS: ReadonlyArray<RecordPaymentPayload['paymentMethod']> = ['eft', 'cash'];

/** PayFast URL-encoding: encodeURIComponent with spaces as '+', per PayFast's signature spec. */
export function payfastEncode(value: string): string {
  return encodeURIComponent(value.trim()).replace(/%20/g, '+');
}

/**
 * MD5 signature over ordered key=value pairs, passphrase appended when set.
 * Checkout requests skip blank values; ITN verification must include every posted
 * field (blank or not) in the order PayFast sent them — pass includeEmpty for that.
 */
export function payfastSignature(params: Array<[string, string]>, passphrase: string, includeEmpty = false): string {
  let str = params.filter(([, v]) => includeEmpty || v !== '').map(([k, v]) => `${k}=${payfastEncode(v)}`).join('&');
  if (passphrase) str += `&passphrase=${payfastEncode(passphrase)}`;
  return createHash('md5').update(str).digest('hex');
}

@Injectable()
export class FinanceService {
  private readonly payfastMerchantId = process.env.PAYFAST_MERCHANT_ID ?? '';
  private readonly payfastMerchantKey = process.env.PAYFAST_MERCHANT_KEY ?? '';
  private readonly payfastPassphrase = process.env.PAYFAST_PASSPHRASE ?? '';
  private readonly isSandbox = process.env.PAYFAST_SANDBOX === 'true';

  constructor(
    private readonly tasksService: TasksService,
    private readonly directorService: DirectorService,
    private readonly financeRepository: FinanceRepository,
    private readonly pdfService: FinancePdfService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  /**
   * Builds a signed PayFast checkout URL. Field order follows PayFast's documented
   * attribute order, which the signature depends on. `mPaymentId` is echoed back in
   * the ITN so the webhook can match the payment to our invoice.
   */
  generatePayFastUrl(amount: number, itemName: string, itemDescription?: string, mPaymentId?: string): string {
    if (!this.payfastMerchantId || !this.payfastMerchantKey) throw new ServiceUnavailableException('PayFast merchant configuration is missing (PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY)');
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Payment amount must be greater than zero');
    if (!process.env.PAYFAST_RETURN_URL || !process.env.PAYFAST_CANCEL_URL || !process.env.PAYFAST_NOTIFY_URL) throw new ServiceUnavailableException('PayFast callback URLs must be explicitly configured');

    const baseUrl = this.isSandbox ? 'https://sandbox.payfast.co.za/eng/process' : 'https://www.payfast.co.za/eng/process';
    const params: Array<[string, string]> = [
      ['merchant_id', this.payfastMerchantId],
      ['merchant_key', this.payfastMerchantKey],
      ['return_url', process.env.PAYFAST_RETURN_URL],
      ['cancel_url', process.env.PAYFAST_CANCEL_URL],
      ['notify_url', process.env.PAYFAST_NOTIFY_URL],
      ['m_payment_id', mPaymentId ?? ''],
      ['amount', amount.toFixed(2)],
      ['item_name', itemName],
      ['item_description', itemDescription ?? ''],
    ];
    const present = params.filter(([, v]) => v !== '');
    const signature = payfastSignature(present, this.payfastPassphrase);
    return `${baseUrl}?${[...present, ['signature', signature]].map(([k, v]) => `${k}=${payfastEncode(v)}`).join('&')}`;
  }

  private get payfastConfigured(): boolean {
    return Boolean(this.payfastMerchantId && this.payfastMerchantKey);
  }

  async createInvoiceTask(payload: CreateInvoicePayload, requestedBy: string) {
    if (!payload.projectId || !payload.invoiceNumber || !Number.isFinite(payload.total) || payload.total <= 0) throw new BadRequestException('projectId, invoiceNumber, and a positive total are required');
    const invoice = await this.financeRepository.insertInvoice({
      projectId: payload.projectId, quoteId: payload.quoteId, invoiceNumber: payload.invoiceNumber, type: payload.type,
      lineItems: payload.lineItems ?? [], subtotal: payload.subtotal, tax: payload.tax, total: payload.total, dueDate: payload.dueDate,
    });
    const payfastUrl = this.payfastConfigured ? this.generatePayFastUrl(payload.total, `Invoice ${payload.invoiceNumber}`, `SAXS Projects Invoice ${payload.invoiceNumber}`, invoice.id) : undefined;
    const taskPayload = { ...payload, invoiceId: invoice.id, ...(payfastUrl ? { payfastUrl } : {}) } as unknown as Record<string, unknown>;
    const task = await this.tasksService.createTask({ agentKey: 'finance', type: 'create_invoice', payload: taskPayload, projectId: payload.projectId, requestedBy });
    if (payload.total >= 5000) {
      const approval = await this.directorService.requestApproval({
        taskId: task.id, agentKey: 'finance', title: `Approve Invoice ${payload.invoiceNumber} (ZAR ${payload.total.toFixed(2)})`,
        summary: `Invoice for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.`,
        payload: taskPayload, notifyChannel: 'whatsapp',
      });
      return { invoice, task, approval, status: 'needs_approval', ...(payfastUrl ? { payfastUrl } : {}) };
    }
    return { invoice, task, status: 'queued', ...(payfastUrl ? { payfastUrl } : {}) };
  }

  async createQuoteTask(payload: CreateQuotePayload, requestedBy: string) {
    if (!payload.projectId || !payload.customerId || !payload.quoteNumber || !Number.isFinite(payload.total) || payload.total <= 0) throw new BadRequestException('projectId, customerId, quoteNumber, and a positive total are required');
    const quote = await this.financeRepository.insertQuote({
      projectId: payload.projectId, customerId: payload.customerId, quoteNumber: payload.quoteNumber,
      lineItems: payload.lineItems ?? [], subtotal: payload.subtotal, tax: payload.tax, total: payload.total, validUntil: payload.validUntil,
    });
    const taskPayload = { ...payload, quoteId: quote.id } as unknown as Record<string, unknown>;
    const task = await this.tasksService.createTask({ agentKey: 'finance', type: 'create_quotation', payload: taskPayload, projectId: payload.projectId, requestedBy });
    const approval = await this.directorService.requestApproval({
      taskId: task.id, agentKey: 'finance', title: `Approve Quotation ${payload.quoteNumber} (ZAR ${payload.total.toFixed(2)})`,
      summary: `Quotation for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.`,
      payload: taskPayload, notifyChannel: 'whatsapp',
    });
    return { quote, task, approval, status: 'needs_approval' };
  }

  /**
   * Manually-reported payment (EFT slip, cash, etc). Persisted as an UNRECONCILED
   * payment row — it never marks the invoice paid. Only gateway-verified payments
   * (see PayfastItnService) reconcile an invoice.
   */
  async recordPayment(payload: RecordPaymentPayload, requestedBy = 'system') {
    if (!payload.invoiceId || !Number.isFinite(payload.amount) || payload.amount <= 0 || !payload.transactionReference) throw new BadRequestException('invoiceId, positive amount, and transactionReference are required');
    // Gateway payments are recorded only by their verified webhook; a manual row with a
    // gateway method could otherwise pre-claim a real gateway reference.
    if (!MANUAL_PAYMENT_METHODS.includes(payload.paymentMethod)) throw new BadRequestException(`paymentMethod must be one of: ${MANUAL_PAYMENT_METHODS.join(', ')} (gateway payments are recorded by their webhook)`);
    const payment = await this.financeRepository.insertPayment({ invoiceId: payload.invoiceId, amount: payload.amount, method: payload.paymentMethod, reference: payload.transactionReference });
    const task = await this.tasksService.createTask({ agentKey: 'finance', type: 'record_payment', payload: { ...payload, paymentId: payment.id } as unknown as Record<string, unknown>, requestedBy });
    await this.tasksService.updateStatus(task.id, 'queued');
    return { taskId: task.id, paymentId: payment.id, reconciled: false, status: 'queued', message: 'Payment recorded as unreconciled; confirmation requires gateway/bank verification.' };
  }

  async listDocuments(kind: 'invoice' | 'quote', status?: string, limit?: number) {
    const allowed = kind === 'invoice' ? INVOICE_STATUSES : QUOTE_STATUSES;
    if (status && !allowed.includes(status)) throw new BadRequestException(`status must be one of: ${allowed.join(', ')}`);
    return this.financeRepository.listDocuments(kind, { status, limit });
  }

  async getDocument(kind: 'invoice' | 'quote', id: string): Promise<FinanceDocument> {
    const doc = await this.financeRepository.getDocument(kind, id);
    if (!doc) throw new NotFoundException(`${kind === 'invoice' ? 'Invoice' : 'Quote'} ${id} not found`);
    return doc;
  }

  /**
   * Renders the persisted document. For an unpaid invoice with PayFast configured, embeds a
   * checkout link for the *outstanding balance* (which is exactly what the ITN handler will
   * accept as amount_gross), tied to the invoice via m_payment_id.
   */
  async renderPdf(kind: 'invoice' | 'quote', id: string): Promise<{ filename: string; pdf: Buffer }> {
    const doc = await this.getDocument(kind, id);
    let payUrl: string | undefined;
    const balance = Math.round((doc.total - doc.amountPaid) * 100) / 100;
    if (kind === 'invoice' && this.payfastConfigured && balance > 0 && !['paid', 'cancelled'].includes(doc.status)) {
      payUrl = this.generatePayFastUrl(balance, `Invoice ${doc.number}`, `SAXS Projects Invoice ${doc.number}`, doc.id);
    }
    const pdf = await this.pdfService.render(doc, { payUrl });
    const safeNumber = doc.number.replace(/[^A-Za-z0-9._-]/g, '_');
    return { filename: `${kind === 'invoice' ? 'Invoice' : 'Quotation'}-${safeNumber}.pdf`, pdf };
  }

  /**
   * Emails the rendered quote/invoice PDF (with the PayFast link for unpaid invoices) to the
   * customer, or to `to` when given. Only reports success once the SMTP server accepted the
   * message; nothing about the document's status is changed.
   */
  async emailDocument(
    kind: 'invoice' | 'quote',
    id: string,
    opts: { to?: string; message?: string },
    requestedBy: string,
  ): Promise<{ sent: true; to: string; messageId: string; accepted: string[]; rejected: string[] }> {
    if (!this.emailService?.isConfigured()) {
      throw new ServiceUnavailableException('Email is not configured (set SMTP_HOST, SMTP_USER and SMTP_PASSWORD). Nothing was sent.');
    }
    const doc = await this.getDocument(kind, id);
    const to = (opts.to ?? doc.customer?.email ?? '').trim();
    if (!to) {
      throw new BadRequestException(`This ${kind} has no customer email address; pass "to" explicitly.`);
    }
    const { filename, pdf } = await this.renderPdf(kind, id);
    const company = process.env.COMPANY_NAME || 'SAXS Projects';
    const label = kind === 'invoice' ? 'Invoice' : 'Quotation';
    const greeting = doc.customer?.contactName ? `Hi ${doc.customer.contactName},` : 'Hi,';
    const balance = Math.round((doc.total - doc.amountPaid) * 100) / 100;
    const body = [
      greeting,
      '',
      opts.message?.trim() ||
        (kind === 'invoice'
          ? `Please find attached ${label.toLowerCase()} ${doc.number}${balance > 0 ? ` for ${doc.currency} ${balance.toFixed(2)}` : ''}.`
          : `Please find attached quotation ${doc.number}${doc.dueDate ? `, valid until ${doc.dueDate}` : ''}.`),
      '',
      'Reply to this email if you have any questions.',
      '',
      company,
    ].join('\n');

    const result = await this.emailService.send({
      to,
      subject: `${company} ${label} ${doc.number}`,
      text: body,
      replyTo: process.env.COMPANY_EMAIL || undefined,
      attachments: [{ filename, content: pdf, contentType: 'application/pdf' }],
    });
    await this.auditService?.record({
      actorType: 'user',
      actorId: requestedBy,
      action: `finance.${kind}_emailed`,
      entityType: kind,
      entityId: doc.id,
      metadata: { to, messageId: result.messageId, accepted: result.accepted, rejected: result.rejected },
    });
    return { sent: true, to, ...result };
  }

  async generateForecast(period: string) {
    return { period, currency: 'ZAR', status: 'not_available', message: 'Forecasts require real historical finance data; no synthetic revenue or profit is returned.', generatedAt: new Date().toISOString() };
  }
}
