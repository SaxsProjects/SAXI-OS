/**
 * Real-Postgres integration test for the finance persistence path. Skipped unless
 * INTEGRATION_DATABASE_URL points at a database initialised with infra/postgres/init.sql
 * (CI provides one via a pgvector service container).
 */
import { Pool } from 'pg';
import { FinanceRepository } from './finance.repository';

const url = process.env.INTEGRATION_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('FinanceRepository against real Postgres', () => {
  let pool: Pool;
  let repo: FinanceRepository;
  let projectId: string;
  let customerId: string;
  const suffix = Date.now().toString(36);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    repo = new FinanceRepository();
    pool = new Pool({ connectionString: url, max: 2 });
    customerId = (await pool.query(`INSERT INTO core.customers (business_name) VALUES ($1) RETURNING id`, [`IT Customer ${suffix}`])).rows[0].id;
    projectId = (await pool.query(`INSERT INTO core.projects (customer_id, name, slug) VALUES ($1, $2, $3) RETURNING id`, [customerId, 'IT Project', `it-${suffix}`])).rows[0].id;
  });

  afterAll(async () => {
    delete process.env.DATABASE_URL;
    await pool.end();
    await (repo as unknown as { pool: Pool }).pool.end();
  });

  it('persists a quote and transitions its status', async () => {
    const q = await repo.insertQuote({ projectId, customerId, quoteNumber: `Q-${suffix}`, lineItems: [{ description: 'Build', amount: 1000 }], subtotal: 1000, tax: 150, total: 1150 });
    expect(q.status).toBe('draft');
    expect((await repo.updateQuoteStatus(q.id, 'sent'))?.status).toBe('sent');
  });

  it('records a verified payment atomically: payment + amount_paid + paid status + receipt, idempotent on replay', async () => {
    const inv = await repo.insertInvoice({ projectId, invoiceNumber: `INV-${suffix}`, type: 'deposit', lineItems: [], subtotal: 1000, tax: 150, total: 1150 });
    const first = await repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 1150, method: 'payfast', reference: `pf-${suffix}`, receiptNumber: `RCPT-${suffix}` });
    expect(first).toMatchObject({ duplicate: false, invoiceStatus: 'paid', amountPaid: 1150, receiptNumber: `RCPT-${suffix}` });

    const replay = await repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 1150, method: 'payfast', reference: `pf-${suffix}`, receiptNumber: `RCPT-${suffix}` });
    expect(replay).toMatchObject({ duplicate: true, paymentId: first.paymentId });

    const detail = await repo.getInvoice(inv.id);
    expect(detail).toMatchObject({ status: 'paid', amountPaid: 1150 });
    const receipts = await pool.query(`SELECT count(*)::int AS n FROM commerce.receipts WHERE invoice_id = $1`, [inv.id]);
    expect(receipts.rows[0].n).toBe(1);
  });

  it('an unreconciled manual row sharing the gateway reference does not block the verified payment', async () => {
    const inv = await repo.insertInvoice({ projectId, invoiceNumber: `INV-U-${suffix}`, type: 'deposit', lineItems: [], subtotal: 50, tax: 0, total: 50 });
    await repo.insertPayment({ invoiceId: inv.id, amount: 50, method: 'payfast', reference: `pf-u-${suffix}` });
    const r = await repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 50, method: 'payfast', reference: `pf-u-${suffix}`, receiptNumber: `RCPT-U-${suffix}` });
    expect(r).toMatchObject({ duplicate: false, invoiceStatus: 'paid' });
  });

  it('getDocument joins line items, customer and project; listDocuments filters and orders', async () => {
    const inv = await repo.insertInvoice({ projectId, invoiceNumber: `INV-D-${suffix}`, type: 'milestone', lineItems: [{ description: 'Design', amount: 700 }, { description: 'Build', amount: 300 }], subtotal: 1000, tax: 150, total: 1150, dueDate: '2026-12-31' });
    const doc = await repo.getDocument('invoice', inv.id);
    expect(doc).toMatchObject({ number: `INV-D-${suffix}`, type: 'milestone', total: 1150, amountPaid: 0, currency: 'ZAR', dueDate: '2026-12-31', projectName: 'IT Project', customer: { businessName: `IT Customer ${suffix}` } });
    expect(doc!.lineItems).toHaveLength(2);
    const q = await repo.insertQuote({ projectId, customerId, quoteNumber: `Q-D-${suffix}`, lineItems: [], subtotal: 1, tax: 0, total: 1, validUntil: '2027-01-15' });
    expect(await repo.getDocument('quote', q.id)).toMatchObject({ kind: 'quote', dueDate: '2027-01-15', currency: 'ZAR' });
    expect(await repo.getDocument('invoice', '00000000-0000-4000-8000-0000000000ff')).toBeNull();
    const drafts = await repo.listDocuments('invoice', { status: 'draft', limit: 200 });
    expect(drafts.some((d) => d.id === inv.id)).toBe(true);
    expect(drafts.every((d) => d.status === 'draft')).toBe(true);
  });

  it('a partial payment increments amount_paid but leaves the invoice unpaid', async () => {
    const inv = await repo.insertInvoice({ projectId, invoiceNumber: `INV-P-${suffix}`, type: 'milestone', lineItems: [], subtotal: 2000, tax: 0, total: 2000 });
    const r = await repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 500, method: 'payfast', reference: `pf-p-${suffix}`, receiptNumber: `RCPT-P-${suffix}` });
    expect(r).toMatchObject({ invoiceStatus: 'draft', amountPaid: 500 });
  });

  it('rolls back the whole transaction when a step fails (duplicate receipt number)', async () => {
    const inv = await repo.insertInvoice({ projectId, invoiceNumber: `INV-R-${suffix}`, type: 'final', lineItems: [], subtotal: 100, tax: 0, total: 100 });
    await expect(repo.recordVerifiedPayment({ invoiceId: inv.id, amount: 100, method: 'payfast', reference: `pf-r-${suffix}`, receiptNumber: `RCPT-${suffix}` })).rejects.toThrow();
    expect(await repo.findPaymentByReference('payfast', `pf-r-${suffix}`)).toBeNull();
    expect(await repo.getInvoice(inv.id)).toMatchObject({ status: 'draft', amountPaid: 0 });
  });
});
