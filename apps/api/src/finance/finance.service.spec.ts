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
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DirectorModule, FinanceModule],
    }).compile();

    financeService = moduleRef.get(FinanceService);
    tasksService = moduleRef.get(TasksService);
    directorService = moduleRef.get(DirectorService);
  });

  it('creates an invoice below ZAR 5000 directly queued without approval', async () => {
    const result = await financeService.createInvoiceTask(
      {
        projectId: 'proj-101',
        invoiceNumber: 'INV-1001',
        type: 'deposit',
        subtotal: 3000,
        tax: 450,
        total: 3450,
      },
      'sales-agent',
    );

    expect(result.status).toBe('queued');
    const task = await tasksService.getTask('finance', result.task.id);
    expect(task.status).toBe('queued');
  });

  it('creates an invoice >= ZAR 5000 that routes through Operations Director approval gate', async () => {
    const result = await financeService.createInvoiceTask(
      {
        projectId: 'proj-102',
        invoiceNumber: 'INV-1002',
        type: 'final',
        subtotal: 10000,
        tax: 1500,
        total: 11500,
      },
      'sales-agent',
    );

    expect(result.status).toBe('needs_approval');
    expect(result.approval).toBeDefined();

    // Verify task is in needs_approval status
    const task = await tasksService.getTask('finance', result.task.id);
    expect(task.status).toBe('needs_approval');

    // Owner approves the invoice
    await directorService.decide(result.approval!.id, 'approve', 'Approved by owner');

    // Task transitions back to queued for execution
    const updatedTask = await tasksService.getTask('finance', result.task.id);
    expect(updatedTask.status).toBe('queued');
  });

  it('creating a quote always triggers Operations Director approval gate', async () => {
    const result = await financeService.createQuoteTask(
      {
        projectId: 'proj-103',
        customerId: 'cust-103',
        quoteNumber: 'Q-2001',
        subtotal: 25000,
        tax: 3750,
        total: 28750,
      },
      'sales-agent',
    );

    expect(result.status).toBe('needs_approval');
    const pendingApprovals = await directorService.listApprovals('pending');
    expect(pendingApprovals.some((a) => a.id === result.approval.id)).toBe(true);
  });

  it('rejecting a quote approval cancels the task', async () => {
    const result = await financeService.createQuoteTask(
      {
        projectId: 'proj-104',
        customerId: 'cust-104',
        quoteNumber: 'Q-2002',
        subtotal: 15000,
        tax: 2250,
        total: 17250,
      },
      'sales-agent',
    );

    await directorService.decide(result.approval.id, 'reject', 'Discount requested');

    const task = await tasksService.getTask('finance', result.task.id);
    expect(task.status).toBe('cancelled');
  });

  it('records payment confirmation and generates automated receipt record', async () => {
    const res = await financeService.recordPayment({
      invoiceId: 'INV-1001',
      amount: 3450,
      paymentMethod: 'payfast',
      transactionReference: 'PF-9920193',
    });

    expect(res.status).toBe('confirmed');
    expect(res.receiptNumber).toBeDefined();
    expect(res.receiptNumber).toMatch(/^REC-/);
  });

  it('validates required payload fields', async () => {
    await expect(
      financeService.createInvoiceTask(
        { projectId: '', invoiceNumber: '', type: 'deposit', subtotal: 0, tax: 0, total: 0 },
        'user',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('generates a financial forecast', async () => {
    const forecast = await financeService.generateForecast('Q4-2026');
    expect(forecast.period).toBe('Q4-2026');
    expect(forecast.netProfit).toBe(115000.0);
  });
});
