import { Injectable, BadRequestException } from '@nestjs/common';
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
  constructor(
    private readonly tasksService: TasksService,
    private readonly directorService: DirectorService,
  ) {}

  async createInvoiceTask(payload: CreateInvoicePayload, requestedBy: string) {
    if (!payload.projectId || !payload.invoiceNumber || payload.total === undefined) {
      throw new BadRequestException('projectId, invoiceNumber, and total are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'finance',
      type: 'create_invoice',
      payload: payload as unknown as Record<string, unknown>,
      projectId: payload.projectId,
      requestedBy,
    });

    // Invoices over ZAR 5,000 require Operations Director approval gate
    if (payload.total >= 5000) {
      const approval = await this.directorService.requestApproval({
        taskId: task.id,
        agentKey: 'finance',
        title: `Approve Invoice ${payload.invoiceNumber} (ZAR ${payload.total.toFixed(2)})`,
        summary: `Invoice for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.`,
        payload: payload as unknown as Record<string, unknown>,
        notifyChannel: 'whatsapp',
      });

      return { task, approval, status: 'needs_approval' };
    }

    return { task, status: 'queued' };
  }

  async createQuoteTask(payload: CreateQuotePayload, requestedBy: string) {
    if (!payload.projectId || !payload.quoteNumber || payload.total === undefined) {
      throw new BadRequestException('projectId, quoteNumber, and total are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'finance',
      type: 'create_quotation',
      payload: payload as unknown as Record<string, unknown>,
      projectId: payload.projectId,
      requestedBy,
    });

    const approval = await this.directorService.requestApproval({
      taskId: task.id,
      agentKey: 'finance',
      title: `Approve Quotation ${payload.quoteNumber} (ZAR ${payload.total.toFixed(2)})`,
      summary: `Quotation for project ${payload.projectId} total ZAR ${payload.total.toFixed(2)} requires owner approval before sending.`,
      payload: payload as unknown as Record<string, unknown>,
      notifyChannel: 'whatsapp',
    });

    return { task, approval, status: 'needs_approval' };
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
