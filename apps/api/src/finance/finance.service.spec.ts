import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';
import { FinanceModule } from './finance.module';
import { FinanceService } from './finance.service';

describe('FinanceService', () => {
  let financeService: FinanceService;
  let tasksService: TasksService;
  let directorService: DirectorService;

  beforeEach(async () => {
    delete process.env.PAYFAST_MERCHANT_ID;
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    financeService = moduleRef.get(FinanceService);
    tasksService = moduleRef.get(TasksService);
    directorService = moduleRef.get(DirectorService);
  });

  it('queues an invoice below ZAR 5000 without approval', async () => {
    const result = await financeService.createInvoiceTask({ projectId: 'proj-101', invoiceNumber: 'INV-1001', type: 'deposit', subtotal: 3000, tax: 450, total: 3450 }, 'sales-agent');
    expect(result.status).toBe('queued');
    expect((await tasksService.getTask('finance', result.task.id)).status).toBe('queued');
  });

  it('routes an invoice >= ZAR 5000 through owner approval', async () => {
    const result = await financeService.createInvoiceTask({ projectId: 'proj-102', invoiceNumber: 'INV-1002', type: 'final', subtotal: 10000, tax: 1500, total: 11500 }, 'sales-agent');
    expect(result.status).toBe('needs_approval');
    if (!('approval' in result)) throw new Error('Expected owner approval for high-value invoice');
    await directorService.decide(result.approval.id, 'approve', 'Approved by owner');
    expect((await tasksService.getTask('finance', result.task.id)).status).toBe('queued');
  });

  it('always routes quotations through owner approval', async () => {
    const result = await financeService.createQuoteTask({ projectId: 'proj-103', customerId: 'cust-103', quoteNumber: 'Q-2001', subtotal: 25000, tax: 3750, total: 28750 }, 'sales-agent');
    expect(result.status).toBe('needs_approval');
    expect((await directorService.listApprovals('pending')).some((a) => a.id === result.approval.id)).toBe(true);
  });

  it('rejecting a quotation cancels the task', async () => {
    const result = await financeService.createQuoteTask({ projectId: 'proj-104', customerId: 'cust-104', quoteNumber: 'Q-2002', subtotal: 15000, tax: 2250, total: 17250 }, 'sales-agent');
    await directorService.decide(result.approval.id, 'reject', 'Discount requested');
    expect((await tasksService.getTask('finance', result.task.id)).status).toBe('cancelled');
  });

  it('does not confirm a payment without gateway or bank verification', async () => {
    const res = await financeService.recordPayment({ invoiceId: 'INV-1001', amount: 3450, paymentMethod: 'eft', transactionReference: 'EFT-9920193' });
    expect(res.status).toBe('queued');
    expect(res.message).toContain('verification');
    expect('receiptNumber' in res).toBe(false);
  });

  it('persists a draft invoice row and links it to the task payload', async () => {
    const result = await financeService.createInvoiceTask({ projectId: 'proj-105', invoiceNumber: 'INV-1005', type: 'deposit', subtotal: 1000, tax: 150, total: 1150 }, 'owner');
    expect(result.invoice).toMatchObject({ invoiceNumber: 'INV-1005', status: 'draft', total: 1150 });
    expect((result.task.payload as Record<string, unknown>).invoiceId).toBe(result.invoice.id);
  });

  it('persists a draft quote row and links it to the task payload', async () => {
    const result = await financeService.createQuoteTask({ projectId: 'proj-106', customerId: 'cust-106', quoteNumber: 'Q-2006', subtotal: 1000, tax: 150, total: 1150 }, 'owner');
    expect(result.quote).toMatchObject({ quoteNumber: 'Q-2006', status: 'draft' });
    expect((result.task.payload as Record<string, unknown>).quoteId).toBe(result.quote.id);
  });

  it('persists a manual payment as unreconciled and never marks the invoice paid', async () => {
    const created = await financeService.createInvoiceTask({ projectId: 'proj-107', invoiceNumber: 'INV-1007', type: 'deposit', subtotal: 1000, tax: 150, total: 1150 }, 'owner');
    const res = await financeService.recordPayment({ invoiceId: created.invoice.id, amount: 1150, paymentMethod: 'eft', transactionReference: 'EFT-1' });
    expect(res.reconciled).toBe(false);
    expect(res.paymentId).toBeDefined();
  });

  it('rejects manual payments that claim a gateway method', async () => {
    await expect(financeService.recordPayment({ invoiceId: 'x', amount: 10, paymentMethod: 'payfast', transactionReference: '1089250' })).rejects.toThrow(BadRequestException);
  });

  it('validates required payload fields', async () => {
    await expect(financeService.createInvoiceTask({ projectId: '', invoiceNumber: '', type: 'deposit', subtotal: 0, tax: 0, total: 0 }, 'user')).rejects.toThrow(BadRequestException);
  });

  it('does not fabricate a forecast without historical finance data', async () => {
    const forecast = await financeService.generateForecast('Q4-2026');
    expect(forecast.status).toBe('not_available');
    expect(forecast.message).toContain('historical finance data');
  });
});