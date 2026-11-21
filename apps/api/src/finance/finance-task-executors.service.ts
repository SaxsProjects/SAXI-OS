import { Injectable, OnModuleInit } from '@nestjs/common';
import { Task } from '@saxi-os/agent-contracts';
import { TaskExecutorRegistry } from '../agents/task-executor-registry.service';
import { FinanceRepository } from './finance.repository';

/**
 * Registers real handlers for the finance task types created by
 * FinanceService. Runs once the task-worker actually claims the task —
 * for a gated action (quote, or an invoice >= ZAR 5000), that only happens
 * after the owner approves it, so "sent" here means "owner authorized
 * dispatch," not that an email/WhatsApp delivery has actually happened yet.
 */
@Injectable()
export class FinanceTaskExecutorsService implements OnModuleInit {
  constructor(
    private readonly registry: TaskExecutorRegistry,
    private readonly financeRepository: FinanceRepository,
  ) {}

  onModuleInit(): void {
    this.registry.register('create_quotation', async (task: Task) => {
      const quoteId = (task.payload as Record<string, unknown>)?.quoteId as string | undefined;
      if (!quoteId) return { status: 'skipped', reason: 'Task payload had no quoteId to update' };
      const updated = await this.financeRepository.updateQuoteStatus(quoteId, 'sent');
      if (!updated) return { status: 'failed', reason: `Quote ${quoteId} not found` };
      return { quoteId: updated.id, status: updated.status };
    });

    this.registry.register('create_invoice', async (task: Task) => {
      const invoiceId = (task.payload as Record<string, unknown>)?.invoiceId as string | undefined;
      if (!invoiceId) return { status: 'skipped', reason: 'Task payload had no invoiceId to update' };
      const current = await this.financeRepository.getInvoice(invoiceId);
      if (!current) return { status: 'failed', reason: `Invoice ${invoiceId} not found` };
      // A fast payer can settle before the worker dispatches; never regress paid/cancelled.
      if (current.status !== 'draft') return { invoiceId, status: current.status, skipped: true };
      const updated = await this.financeRepository.updateInvoiceStatus(invoiceId, 'sent');
      if (!updated) return { status: 'failed', reason: `Invoice ${invoiceId} not found` };
      return { invoiceId: updated.id, status: updated.status };
    });

    this.registry.register('record_payment', async (task: Task) => {
      const paymentId = (task.payload as Record<string, unknown>)?.paymentId as string | undefined;
      return { paymentId, recorded: Boolean(paymentId), verified: false, message: 'Payment recorded; verification requires gateway/bank confirmation.' };
    });
  }
}
