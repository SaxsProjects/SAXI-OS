import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from './finance.module';
import { FinanceDocument, FinanceRepository } from './finance.repository';
import { FinancePdfService } from './finance-pdf.service';
import { FinanceService } from './finance.service';

const baseDoc: FinanceDocument = {
  kind: 'invoice', id: '00000000-0000-4000-8000-000000000001', number: 'INV-77', status: 'sent', type: 'deposit',
  lineItems: [{ description: 'Discovery workshop', amount: 1000 }], subtotal: 1000, tax: 150, total: 1150, amountPaid: 0,
  currency: 'ZAR', issuedAt: '2026-11-22T08:00:00.000Z', dueDate: '2026-12-06', projectName: 'Portal', customer: { businessName: 'Acme', contactName: null, email: null },
};

describe('FinancePdfService', () => {
  const svc = new FinancePdfService();

  it('produces a structurally valid PDF with the document number in its metadata', async () => {
    const pdf = await svc.render(baseDoc, { compress: false });
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('(Invoice INV-77)');
  });

  it('embeds the pay link as a clickable URI annotation only when given one', async () => {
    const url = 'https://sandbox.payfast.co.za/eng/process?merchant_id=1&signature=abc';
    expect((await svc.render(baseDoc, { compress: false, payUrl: url })).toString('latin1')).toContain('/URI (https://sandbox.payfast.co.za/eng/process?merchant_id=1&signature=abc)');
    expect((await svc.render(baseDoc, { compress: false })).toString('latin1')).not.toContain('/URI');
  });

  it('paginates long documents instead of overflowing the page', async () => {
    const many = { ...baseDoc, lineItems: Array.from({ length: 80 }, (_, i) => ({ description: `Line ${i + 1}`, amount: 10 })) };
    const pages = (await svc.render(many, { compress: false })).toString('latin1').match(/\/Type \/Page\b/g) ?? [];
    expect(pages.length).toBeGreaterThan(1);
  });

  it('renders a quote with no customer or line items without throwing', async () => {
    const pdf = await svc.render({ ...baseDoc, kind: 'quote', number: 'Q-1', lineItems: [], customer: null, projectName: null, dueDate: null }, { compress: false });
    expect(pdf.toString('latin1')).toContain('(Quotation Q-1)');
  });
});

describe('FinanceService document endpoints', () => {
  let service: FinanceService;
  let repo: FinanceRepository;
  let renderSpy: jest.SpyInstance;

  const setup = async (payfast: boolean) => {
    for (const k of ['PAYFAST_MERCHANT_ID', 'PAYFAST_MERCHANT_KEY', 'PAYFAST_RETURN_URL', 'PAYFAST_CANCEL_URL', 'PAYFAST_NOTIFY_URL']) delete process.env[k];
    if (payfast) Object.assign(process.env, { PAYFAST_MERCHANT_ID: '10000100', PAYFAST_MERCHANT_KEY: 'k', PAYFAST_RETURN_URL: 'https://x.test/ok', PAYFAST_CANCEL_URL: 'https://x.test/c', PAYFAST_NOTIFY_URL: 'https://x.test/n' });
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    service = moduleRef.get(FinanceService);
    repo = moduleRef.get(FinanceRepository);
    renderSpy = jest.spyOn(moduleRef.get(FinancePdfService), 'render');
  };

  afterEach(() => {
    for (const k of ['PAYFAST_MERCHANT_ID', 'PAYFAST_MERCHANT_KEY', 'PAYFAST_RETURN_URL', 'PAYFAST_CANCEL_URL', 'PAYFAST_NOTIFY_URL']) delete process.env[k];
    jest.restoreAllMocks();
  });

  it('lists persisted invoices newest first and filters by status', async () => {
    await setup(false);
    await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV-A', type: 'deposit', lineItems: [], subtotal: 1, tax: 0, total: 1 });
    await new Promise((r) => setTimeout(r, 5));
    const b = await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV-B', type: 'deposit', lineItems: [], subtotal: 1, tax: 0, total: 1 });
    await repo.updateInvoiceStatus(b.id, 'sent');
    expect((await service.listDocuments('invoice')).map((i) => i.number)).toEqual(['INV-B', 'INV-A']);
    expect((await service.listDocuments('invoice', 'sent')).map((i) => i.number)).toEqual(['INV-B']);
    await expect(service.listDocuments('invoice', 'bogus')).rejects.toThrow(/status must be one of/);
  });

  it('404s for an unknown document', async () => {
    await setup(false);
    await expect(service.renderPdf('invoice', '00000000-0000-4000-8000-0000000000ff')).rejects.toThrow(NotFoundException);
  });

  it('embeds a PayFast link for the outstanding balance on an unpaid invoice, with a safe filename', async () => {
    await setup(true);
    const inv = await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV/9 "x"', type: 'final', lineItems: [{ description: 'Build', amount: 2000 }], subtotal: 2000, tax: 0, total: 2000 });
    await repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 500, method: 'payfast', reference: 'r1', receiptNumber: 'R1' });
    const out = await service.renderPdf('invoice', inv.id);
    expect(out.filename).toBe('Invoice-INV_9__x_.pdf');
    expect(out.pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const payUrl = new URL(renderSpy.mock.calls[0][1].payUrl);
    expect(payUrl.searchParams.get('amount')).toBe('1500.00');
    expect(payUrl.searchParams.get('m_payment_id')).toBe(inv.id);
  });

  it('omits the pay link once an invoice is fully paid, and for quotes', async () => {
    await setup(true);
    const inv = await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV-P', type: 'final', lineItems: [], subtotal: 100, tax: 0, total: 100 });
    await repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 100, method: 'payfast', reference: 'r2', receiptNumber: 'R2' });
    await service.renderPdf('invoice', inv.id);
    const q = await repo.insertQuote({ projectId: 'p', customerId: 'c', quoteNumber: 'Q-9', lineItems: [], subtotal: 1, tax: 0, total: 1 });
    await service.renderPdf('quote', q.id);
    expect(renderSpy.mock.calls.map((c) => c[1].payUrl)).toEqual([undefined, undefined]);
  });
});
