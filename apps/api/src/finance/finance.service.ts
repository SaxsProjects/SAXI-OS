import { Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DirectorService } from '../director/director.service';
import { TasksService } from '../agents/tasks.service';
import { FinanceRepository } from './finance.repository';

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

@Injectable()
export class FinanceService {
  private readonly payfastMerchantId = process.env.PAYFAST_MERCHANT_ID ?? '';
  private readonly payfastPassphrase = process.env.PAYFAST_PASSPHRASE ?? '';
  private readonly isSandbox = process.env.PAYFAST_SANDBOX === 'true';

  constructor(private readonly tasksService: TasksService, private readonly directorService: DirectorService) {}

  generatePayFastUrl(amount: number, itemName: string, itemDescription?: string): string {
    if (!this.payfastMerchantId) throw new ServiceUnavailableException('PayFast merchant configuration is missing');
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Payment amount must be greater than zero');

    const baseUrl = this.isSandbox ? 'https://sandbox.payfast.co.za/eng/process' : 'https://www.payfast.co.za/eng/process';
    if (!process.env.PAYFAST_RETURN_URL || !process.env.PAYFAST_CANCEL_URL || !process.env.PAYFAST_NOTIFY_URL) throw new ServiceUnavailableException('PayFast callback URLs must be explicitly configured');
    const params: Record<string, string> = {
      merchant_id: this.payfastMerchantId,
      return_url: process.env.PAYFAST_RETURN_URL,
      cancel_url: process.env.PAYFAST_CANCEL_URL,
      notify_url: process.env.PAYFAST_NOTIFY_URL,
      amount: amount.toFixed(2),
      item_name: itemName,
    };
    if (itemDescription) params.item_description = itemDescription;

    let pfParamString = Object.keys(params).map((key) => `${key}=${encodeURIComponent(params[key].trim()).replace(/%20/g, '+')}`).join('&');
    if (this.payfastPassphrase) pfParamString += `&passphrase=${encodeURIComponent(this.payfastPassphrase.trim()).replace(/%20/g, '+')}`;
    params.signature = createHash('md5').update(pfParamString).digest('hex');

    return `${baseUrl}?${Object.keys(params).map((key) => `${key}=${encodeURIComponent(params[key].trim()).replace(/%20/g, '+')}`).join('&')}`;
  }

  async createInvoiceTask(payload: CreateInvoicePayload, requestedBy: string) {
    if (!payload.projectId || !payload.invoiceNumber || payload.total === undefined) throw new BadRequestException('projectId, invoiceNumber, and total are required');
    const payfastUrl = this.payfastMerchantId ? this.generatePayFastUrl(payload.total, `Invoice ${payload.invoiceNumber}`, `SAXS Projects Invoice ${payload.invoiceNumber}`) : undefined;
    const task = await this.tasksService.createTask({ agentKey: 'finance', type: 'create_invoice', payload: { ...payload, ...(payfastUrl ? { payfastUrl } : {}) } as unknown as Record<string, unknown>, projectId: payload.projectId, requestedBy });
    if (payload.total >= 5000) {
      const approval = await this.directorService.requestApproval({
        taskId: task.id, agentKey: 'finance', title: `Approve Invoice ${payload.invoiceNumber} (ZAR ${payload.total.toFixed(2)})`,
        summary: `Invoice for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.`,
        payload: { ...payload, ...(payfastUrl ? { payfastUrl } : {}) } as unknown as Record<string, unknown>, notifyChannel: 'whatsapp',
      });
      return { task, approval, status: 'needs_approval', ...(payfastUrl ? { payfastUrl } : {}) };
    }
    return { task, status: 'queued', ...(payfastUrl ? { payfastUrl } : {}) };
  }

  async createQuoteTask(payload: CreateQuotePayload, requestedBy: string) {
    if (!payload.projectId || !payload.quoteNumber || payload.total === undefined) throw new BadRequestException('projectId, quoteNumber, and total are required');
    const payfastUrl = this.payfastMerchantId ? this.generatePayFastUrl(payload.total, `Quotation ${payload.quoteNumber}`, `SAXS Projects Quotation ${payload.quoteNumber}`) : undefined;
    const task = await this.tasksService.createTask({ agentKey: 'finance', type: 'create_quotation', payload: { ...payload, ...(payfastUrl ? { payfastUrl } : {}) } as unknown as Record<string, unknown>, projectId: payload.projectId, requestedBy });
    const approval = await this.directorService.requestApproval({
      taskId: task.id, agentKey: 'finance', title: `Approve Quotation ${payload.quoteNumber} (ZAR ${payload.total.toFixed(2)})`,
      summary: `Quotation for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.`,
      payload: { ...payload, payfastUrl } as unknown as Record<string, unknown>, notifyChannel: 'whatsapp',
    });
    return { task, approval, status: 'needs_approval', payfastUrl };
  }

  async recordPayment(payload: RecordPaymentPayload, requestedBy = 'system') {
    if (!payload.invoiceId || !Number.isFinite(payload.amount) || payload.amount <= 0 || !payload.transactionReference) throw new BadRequestException('invoiceId, positive amount, and transactionReference are required');
    const task = await this.tasksService.createTask({ agentKey: 'finance', type: 'record_payment', payload: payload as unknown as Record<string, unknown>, requestedBy });
    await this.tasksService.updateStatus(task.id, 'queued');
    return { taskId: task.id, status: 'queued', message: 'Payment recorded as a task; confirmation requires gateway/bank verification.' };
  }

  async generateForecast(period: string) {
    return { period, currency: 'ZAR', status: 'not_available', message: 'Forecasts require real historical finance data; no synthetic revenue or profit is returned.', generatedAt: new Date().toISOString() };
  }
}