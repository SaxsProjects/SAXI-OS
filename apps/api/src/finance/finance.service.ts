import { Injectable, BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DirectorService } from '../director/director.service';
import { TasksService } from '../agents/tasks.service';

export interface CreateInvoicePayload {
  projectId: string;
  customerId?: string;
  quoteId?: string;
  invoiceNumber: string;
  type: 'deposit' | 'milestone' | 'final';
  subtotal: number;
  tax: number;
  total: number;
  lineItems?: Array<{ description: string; amount: number }>;
  dueDate?: string;
}

export interface CreateQuotePayload {
  projectId: string;
  customerId: string;
  quoteNumber: string;
  subtotal: number;
  tax: number;
  total: number;
  lineItems?: Array<{ description: string; amount: number }>;
  validUntil?: string;
}

export interface RecordPaymentPayload {
  invoiceId: string;
  amount: number;
  paymentMethod: 'eft' | 'payfast' | 'yoco' | 'ozow' | 'cash';
  transactionReference: string;
  customerPhone?: string;
}

@Injectable()
export class FinanceService {
  private readonly payfastMerchantId: string;
  private readonly payfastMerchantKey: string;
  private readonly payfastPassphrase: string;
  private readonly isSandbox: boolean;

  constructor(
    private readonly tasksService: TasksService,
    private readonly directorService: DirectorService,
  ) {
    this.payfastMerchantId = process.env.PAYFAST_MERCHANT_ID ?? '36591953';
    this.payfastMerchantKey = process.env.PAYFAST_MERCHANT_KEY ?? 'ferqarait7uxc';
    this.payfastPassphrase = process.env.PAYFAST_PASSPHRASE ?? 'Phathutshedzo14';
    this.isSandbox = process.env.PAYFAST_SANDBOX === 'true';
  }

  generatePayFastUrl(amount: number, itemName: string, itemDescription?: string): string {
    const baseUrl = this.isSandbox
      ? 'https://sandbox.payfast.co.za/eng/process'
      : 'https://www.payfast.co.za/eng/process';

    const params: Record<string, string> = {
      merchant_id: this.payfastMerchantId,
      merchant_key: this.payfastMerchantKey,
      return_url: 'https://www.saxsprojects.co.za/payment/success',
      cancel_url: 'https://www.saxsprojects.co.za/payment/cancel',
      notify_url: 'https://api.saxiprojects.co.za/finance/payfast/itn',
      amount: amount.toFixed(2),
      item_name: itemName,
    };

    if (itemDescription) {
      params.item_description = itemDescription;
    }

    // Generate MD5 signature per PayFast security spec
    let pfParamString = Object.keys(params)
      .map((key) => `${key}=${encodeURIComponent(params[key].trim()).replace(/%20/g, '+')}`)
      .join('&');

    if (this.payfastPassphrase) {
      pfParamString += `&passphrase=${encodeURIComponent(this.payfastPassphrase.trim()).replace(/%20/g, '+')}`;
    }

    const signature = createHash('md5').update(pfParamString).digest('hex');
    params.signature = signature;

    const queryString = Object.keys(params)
      .map((key) => `${key}=${encodeURIComponent(params[key].trim()).replace(/%20/g, '+')}`)
      .join('&');

    return `${baseUrl}?${queryString}`;
  }

  async createInvoiceTask(payload: CreateInvoicePayload, requestedBy: string) {
    if (!payload.projectId || !payload.invoiceNumber || payload.total === undefined) {
      throw new BadRequestException('projectId, invoiceNumber, and total are required');
    }

    const payfastUrl = this.generatePayFastUrl(
      payload.total,
      `Invoice ${payload.invoiceNumber}`,
      `SAXS Projects Invoice ${payload.invoiceNumber} for project ${payload.projectId}`,
    );

    const task = await this.tasksService.createTask({
      agentKey: 'finance',
      type: 'create_invoice',
      payload: { ...payload, payfastUrl } as unknown as Record<string, unknown>,
      projectId: payload.projectId,
      requestedBy,
    });

    // Invoices over ZAR 5,000 require Operations Director approval gate
    if (payload.total >= 5000) {
      const approval = await this.directorService.requestApproval({
        taskId: task.id,
        agentKey: 'finance',
        title: `Approve Invoice ${payload.invoiceNumber} (ZAR ${payload.total.toFixed(2)})`,
        summary: `Invoice for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.\nPayFast Link: ${payfastUrl}`,
        payload: { ...payload, payfastUrl } as unknown as Record<string, unknown>,
        notifyChannel: 'whatsapp',
      });

      return { task, approval, status: 'needs_approval', payfastUrl };
    }

    return { task, status: 'queued', payfastUrl };
  }

  async createQuoteTask(payload: CreateQuotePayload, requestedBy: string) {
    if (!payload.projectId || !payload.quoteNumber || payload.total === undefined) {
      throw new BadRequestException('projectId, quoteNumber, and total are required');
    }

    const payfastUrl = this.generatePayFastUrl(
      payload.total,
      `Quotation ${payload.quoteNumber}`,
      `SAXS Projects Quotation ${payload.quoteNumber} for project ${payload.projectId}`,
    );

    const task = await this.tasksService.createTask({
      agentKey: 'finance',
      type: 'create_quotation',
      payload: { ...payload, payfastUrl } as unknown as Record<string, unknown>,
      projectId: payload.projectId,
      requestedBy,
    });

    const approval = await this.directorService.requestApproval({
      taskId: task.id,
      agentKey: 'finance',
      title: `Approve Quotation ${payload.quoteNumber} (ZAR ${payload.total.toFixed(2)})`,
      summary: `Quotation for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.\nPayFast Link: ${payfastUrl}`,
      payload: { ...payload, payfastUrl } as unknown as Record<string, unknown>,
      notifyChannel: 'whatsapp',
    });

    return { task, approval, status: 'needs_approval', payfastUrl };
  }

  async recordPayment(payload: RecordPaymentPayload, requestedBy: string = 'system') {
    if (!payload.invoiceId || !payload.amount || !payload.transactionReference) {
      throw new BadRequestException('invoiceId, amount, and transactionReference are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'finance',
      type: 'create_receipt',
      payload: payload as unknown as Record<string, unknown>,
      requestedBy,
    });

    const receiptNumber = `REC-${Date.now().toString().slice(-6)}`;
    await this.tasksService.updateStatus(task.id, 'completed', {
      result: {
        receiptNumber,
        paidAmount: payload.amount,
        paymentMethod: payload.paymentMethod,
        transactionReference: payload.transactionReference,
        confirmedAt: new Date().toISOString(),
      },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      receiptNumber,
      paidAmount: payload.amount,
      paymentMethod: payload.paymentMethod,
      transactionReference: payload.transactionReference,
      status: 'confirmed',
    };
  }

  async generateForecast(period: string) {
    return {
      period,
      currency: 'ZAR',
      projectedRevenue: 150000.0,
      projectedExpenses: 35000.0,
      netProfit: 115000.0,
      generatedAt: new Date().toISOString(),
    };
  }
}
