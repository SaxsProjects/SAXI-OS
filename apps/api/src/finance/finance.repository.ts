import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';

export interface QuoteRecord {
  id: string;
  quoteNumber: string;
  status: QuoteStatus;
  total: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  total: number;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  amount: number;
  method: string;
  reference: string | null;
  reconciled: boolean;
}

export interface InsertQuoteInput {
  projectId: string;
  customerId: string;
  quoteNumber: string;
  lineItems: Array<{ description: string; amount: number }>;
  subtotal: number;
  tax: number;
  total: number;
  validUntil?: string;
}

export interface InsertInvoiceInput {
  projectId: string;
  quoteId?: string;
  invoiceNumber: string;
  type: 'deposit' | 'milestone' | 'final';
  lineItems: Array<{ description: string; amount: number }>;
  subtotal: number;
  tax: number;
  total: number;
  dueDate?: string;
}

export interface FinanceDocument {
  kind: 'invoice' | 'quote';
  id: string;
  number: string;
  status: string;
  type?: string;
  lineItems: Array<{ description: string; amount: number }>;
  subtotal: number;
  tax: number;
  total: number;
  amountPaid: number;
  currency: string;
  issuedAt: string;
  /** Invoice due date or quote valid-until date (YYYY-MM-DD). */
  dueDate: string | null;
  projectName: string | null;
  customer: { businessName: string; contactName: string | null; email: string | null } | null;
}

export interface FinanceListItem {
  id: string;
  number: string;
  status: string;
  total: number;
  amountPaid: number;
  createdAt: string;
}

/** pg returns `date` columns as local-midnight Date objects; format without a UTC shift. */
function toIsoDate(d: Date | string): string {
  if (typeof d === 'string') return d.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface InvoiceDetail extends InvoiceRecord {
  amountPaid: number;
}

export interface VerifiedPaymentInput {
  invoiceId: string;
  amount: number;
  method: string;
  reference: string;
  receiptNumber: string;
}

export interface VerifiedPaymentResult {
  duplicate: boolean;
  paymentId: string;
  invoiceStatus?: InvoiceStatus;
  amountPaid?: number;
  receiptNumber?: string;
}

export interface InsertPaymentInput {
  invoiceId: string;
  amount: number;
  method: string;
  reference?: string;
}

/**
 * Real persistence for quotes/invoices/payments. Uses Postgres when
 * DATABASE_URL is configured (matching every other repository in this
 * codebase); falls back to an in-memory store for local dev/tests, same
 * honesty tradeoff the rest of the app already makes elsewhere.
 */
@Injectable()
export class FinanceRepository {
  private readonly pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }) : null;
  private readonly memoryQuotes = new Map<string, QuoteRecord>();
  private readonly memoryInvoices = new Map<string, InvoiceRecord>();
  private readonly memoryPayments = new Map<string, PaymentRecord>();
  private readonly memoryAmountPaid = new Map<string, number>();
  private readonly memoryQuoteInputs = new Map<string, InsertQuoteInput & { createdAt: string }>();
  private readonly memoryInvoiceInputs = new Map<string, InsertInvoiceInput & { createdAt: string }>();

  /** Full document data (line items, customer, project) for rendering a quote or invoice. */
  async getDocument(kind: 'invoice' | 'quote', id: string): Promise<FinanceDocument | null> {
    if (this.pool) {
      const sql = kind === 'invoice'
        ? `SELECT i.id, i.invoice_number AS number, i.status, i.type, i.line_items, i.subtotal, i.tax, i.total, i.amount_paid,
                  'ZAR' AS currency, i.due_date AS date_due, i.created_at, p.name AS project_name,
                  c.business_name, c.contact_name, c.email
             FROM commerce.invoices i
             JOIN core.projects p ON p.id = i.project_id
             JOIN core.customers c ON c.id = p.customer_id
            WHERE i.id = $1`
        : `SELECT q.id, q.quote_number AS number, q.status, NULL AS type, q.line_items, q.subtotal, q.tax, q.total, 0 AS amount_paid,
                  q.currency, q.valid_until AS date_due, q.created_at, p.name AS project_name,
                  c.business_name, c.contact_name, c.email
             FROM commerce.quotes q
             JOIN core.projects p ON p.id = q.project_id
             JOIN core.customers c ON c.id = q.customer_id
            WHERE q.id = $1`;
      const result = await this.pool.query(sql, [id]);
      const r = result.rows[0];
      if (!r) return null;
      return {
        kind, id: r.id, number: r.number, status: r.status, type: r.type ?? undefined,
        lineItems: Array.isArray(r.line_items) ? r.line_items : [],
        subtotal: Number(r.subtotal), tax: Number(r.tax), total: Number(r.total), amountPaid: Number(r.amount_paid),
        currency: r.currency ?? 'ZAR', issuedAt: new Date(r.created_at).toISOString(),
        dueDate: r.date_due ? toIsoDate(r.date_due) : null,
        projectName: r.project_name, customer: { businessName: r.business_name, contactName: r.contact_name, email: r.email },
      };
    }
    if (kind === 'invoice') {
      const rec = this.memoryInvoices.get(id);
      const input = this.memoryInvoiceInputs.get(id);
      if (!rec || !input) return null;
      return {
        kind, id, number: rec.invoiceNumber, status: rec.status, type: input.type, lineItems: input.lineItems,
        subtotal: input.subtotal, tax: input.tax, total: input.total, amountPaid: this.memoryAmountPaid.get(id) ?? 0,
        currency: 'ZAR', issuedAt: input.createdAt, dueDate: input.dueDate ?? null, projectName: null, customer: null,
      };
    }
    const rec = this.memoryQuotes.get(id);
    const input = this.memoryQuoteInputs.get(id);
    if (!rec || !input) return null;
    return {
      kind, id, number: rec.quoteNumber, status: rec.status, lineItems: input.lineItems,
      subtotal: input.subtotal, tax: input.tax, total: input.total, amountPaid: 0,
      currency: 'ZAR', issuedAt: input.createdAt, dueDate: input.validUntil ?? null, projectName: null, customer: null,
    };
  }

  async listDocuments(kind: 'invoice' | 'quote', opts: { status?: string; limit?: number } = {}): Promise<FinanceListItem[]> {
    const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 50), 1), 200);
    if (this.pool) {
      const table = kind === 'invoice' ? 'commerce.invoices' : 'commerce.quotes';
      const numberCol = kind === 'invoice' ? 'invoice_number' : 'quote_number';
      const paidCol = kind === 'invoice' ? 'amount_paid' : '0';
      const result = await this.pool.query(
        `SELECT id, ${numberCol} AS number, status, total, ${paidCol} AS amount_paid, created_at
           FROM ${table}
          WHERE ($1::text IS NULL OR status = $1)
          ORDER BY created_at DESC
          LIMIT $2`,
        [opts.status ?? null, limit],
      );
      return result.rows.map((r) => ({ id: r.id, number: r.number, status: r.status, total: Number(r.total), amountPaid: Number(r.amount_paid), createdAt: new Date(r.created_at).toISOString() }));
    }
    const rows = kind === 'invoice'
      ? [...this.memoryInvoices.values()].map((r) => ({ id: r.id, number: r.invoiceNumber, status: r.status as string, total: r.total, amountPaid: this.memoryAmountPaid.get(r.id) ?? 0, createdAt: this.memoryInvoiceInputs.get(r.id)?.createdAt ?? '' }))
      : [...this.memoryQuotes.values()].map((r) => ({ id: r.id, number: r.quoteNumber, status: r.status as string, total: r.total, amountPaid: 0, createdAt: this.memoryQuoteInputs.get(r.id)?.createdAt ?? '' }));
    return rows.filter((r) => !opts.status || r.status === opts.status).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async insertQuote(input: InsertQuoteInput): Promise<QuoteRecord> {
    if (this.pool) {
      const result = await this.pool.query(
        `INSERT INTO commerce.quotes (project_id, customer_id, quote_number, status, line_items, subtotal, tax, total, valid_until)
         VALUES ($1, $2, $3, 'draft', $4::jsonb, $5, $6, $7, $8)
         RETURNING id, quote_number, status, total`,
        [input.projectId, input.customerId, input.quoteNumber, JSON.stringify(input.lineItems), input.subtotal, input.tax, input.total, input.validUntil ?? null],
      );
      const row = result.rows[0];
      return { id: row.id, quoteNumber: row.quote_number, status: row.status, total: Number(row.total) };
    }
    const record: QuoteRecord = { id: randomUUID(), quoteNumber: input.quoteNumber, status: 'draft', total: input.total };
    this.memoryQuotes.set(record.id, record);
    this.memoryQuoteInputs.set(record.id, { ...input, createdAt: new Date().toISOString() });
    return record;
  }

  async updateQuoteStatus(id: string, status: QuoteStatus): Promise<QuoteRecord | null> {
    if (this.pool) {
      const result = await this.pool.query(
        `UPDATE commerce.quotes SET status = $2 WHERE id = $1 RETURNING id, quote_number, status, total`,
        [id, status],
      );
      const row = result.rows[0];
      return row ? { id: row.id, quoteNumber: row.quote_number, status: row.status, total: Number(row.total) } : null;
    }
    const record = this.memoryQuotes.get(id);
    if (!record) return null;
    record.status = status;
    return record;
  }

  async insertInvoice(input: InsertInvoiceInput): Promise<InvoiceRecord> {
    if (this.pool) {
      const result = await this.pool.query(
        `INSERT INTO commerce.invoices (project_id, quote_id, invoice_number, type, status, line_items, subtotal, tax, total, due_date)
         VALUES ($1, $2, $3, $4, 'draft', $5::jsonb, $6, $7, $8, $9)
         RETURNING id, invoice_number, status, total`,
        [input.projectId, input.quoteId ?? null, input.invoiceNumber, input.type, JSON.stringify(input.lineItems), input.subtotal, input.tax, input.total, input.dueDate ?? null],
      );
      const row = result.rows[0];
      return { id: row.id, invoiceNumber: row.invoice_number, status: row.status, total: Number(row.total) };
    }
    const record: InvoiceRecord = { id: randomUUID(), invoiceNumber: input.invoiceNumber, status: 'draft', total: input.total };
    this.memoryInvoices.set(record.id, record);
    this.memoryInvoiceInputs.set(record.id, { ...input, createdAt: new Date().toISOString() });
    return record;
  }

  async updateInvoiceStatus(id: string, status: InvoiceStatus): Promise<InvoiceRecord | null> {
    if (this.pool) {
      const result = await this.pool.query(
        `UPDATE commerce.invoices SET status = $2 WHERE id = $1 RETURNING id, invoice_number, status, total`,
        [id, status],
      );
      const row = result.rows[0];
      return row ? { id: row.id, invoiceNumber: row.invoice_number, status: row.status, total: Number(row.total) } : null;
    }
    const record = this.memoryInvoices.get(id);
    if (!record) return null;
    record.status = status;
    return record;
  }

  async getInvoice(id: string): Promise<InvoiceDetail | null> {
    if (this.pool) {
      const result = await this.pool.query(
        `SELECT id, invoice_number, status, total, amount_paid FROM commerce.invoices WHERE id = $1`,
        [id],
      );
      const row = result.rows[0];
      return row ? { id: row.id, invoiceNumber: row.invoice_number, status: row.status, total: Number(row.total), amountPaid: Number(row.amount_paid) } : null;
    }
    const record = this.memoryInvoices.get(id);
    return record ? { ...record, amountPaid: this.memoryAmountPaid.get(id) ?? 0 } : null;
  }

  async findPaymentByReference(method: string, reference: string): Promise<PaymentRecord | null> {
    if (this.pool) {
      const result = await this.pool.query(
        `SELECT id, invoice_id, amount, method, reference, reconciled FROM commerce.payments WHERE method = $1 AND reference = $2 AND reconciled LIMIT 1`,
        [method, reference],
      );
      const row = result.rows[0];
      return row ? { id: row.id, invoiceId: row.invoice_id, amount: Number(row.amount), method: row.method, reference: row.reference, reconciled: row.reconciled } : null;
    }
    for (const p of this.memoryPayments.values()) if (p.method === method && p.reference === reference && p.reconciled) return p;
    return null;
  }

  /**
   * Records a payment that has been independently verified by the gateway
   * (signature + server-side validation + amount match). Atomically inserts
   * a reconciled payment, bumps amount_paid, marks the invoice paid once
   * fully settled, and issues a receipt row. Idempotent per gateway reference.
   */
  async recordVerifiedPayment(input: VerifiedPaymentInput): Promise<VerifiedPaymentResult> {
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const existing = await client.query(
          `SELECT id FROM commerce.payments WHERE method = $1 AND reference = $2 AND reconciled LIMIT 1`,
          [input.method, input.reference],
        );
        if (existing.rows[0]) {
          await client.query('ROLLBACK');
          return { duplicate: true, paymentId: existing.rows[0].id };
        }
        const payment = await client.query(
          `INSERT INTO commerce.payments (invoice_id, amount, method, reference, reconciled)
           VALUES ($1, $2, $3, $4, true) RETURNING id`,
          [input.invoiceId, input.amount, input.method, input.reference],
        );
        const invoice = await client.query(
          `UPDATE commerce.invoices
              SET amount_paid = amount_paid + $2,
                  status = CASE WHEN amount_paid + $2 >= total THEN 'paid' ELSE status END
            WHERE id = $1
        RETURNING status, amount_paid`,
          [input.invoiceId, input.amount],
        );
        const receipt = await client.query(
          `INSERT INTO commerce.receipts (invoice_id, receipt_number, amount, method, paid_at)
           VALUES ($1, $2, $3, $4, now()) RETURNING receipt_number`,
          [input.invoiceId, input.receiptNumber, input.amount, input.method],
        );
        await client.query('COMMIT');
        return {
          duplicate: false,
          paymentId: payment.rows[0].id,
          invoiceStatus: invoice.rows[0]?.status,
          amountPaid: Number(invoice.rows[0]?.amount_paid ?? 0),
          receiptNumber: receipt.rows[0].receipt_number,
        };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        // Concurrent retry of the same ITN lost the race on payments_reconciled_reference_uq.
        if ((err as { code?: string; constraint?: string }).code === '23505' && (err as { constraint?: string }).constraint === 'payments_reconciled_reference_uq') {
          const winner = await this.findPaymentByReference(input.method, input.reference);
          if (winner) return { duplicate: true, paymentId: winner.id };
        }
        throw err;
      } finally {
        client.release();
      }
    }
    const existing = await this.findPaymentByReference(input.method, input.reference);
    if (existing) return { duplicate: true, paymentId: existing.id };
    const invoice = this.memoryInvoices.get(input.invoiceId);
    if (!invoice) throw new Error(`Invoice ${input.invoiceId} not found`);
    const payment: PaymentRecord = { id: randomUUID(), invoiceId: input.invoiceId, amount: input.amount, method: input.method, reference: input.reference, reconciled: true };
    this.memoryPayments.set(payment.id, payment);
    const amountPaid = (this.memoryAmountPaid.get(input.invoiceId) ?? 0) + input.amount;
    this.memoryAmountPaid.set(input.invoiceId, amountPaid);
    if (amountPaid >= invoice.total) invoice.status = 'paid';
    return { duplicate: false, paymentId: payment.id, invoiceStatus: invoice.status, amountPaid, receiptNumber: input.receiptNumber };
  }

  async insertPayment(input: InsertPaymentInput): Promise<PaymentRecord> {
    if (this.pool) {
      const result = await this.pool.query(
        `INSERT INTO commerce.payments (invoice_id, amount, method, reference, reconciled)
         VALUES ($1, $2, $3, $4, false)
         RETURNING id, invoice_id, amount, method, reference, reconciled`,
        [input.invoiceId, input.amount, input.method, input.reference ?? null],
      );
      const row = result.rows[0];
      return { id: row.id, invoiceId: row.invoice_id, amount: Number(row.amount), method: row.method, reference: row.reference, reconciled: row.reconciled };
    }
    const record: PaymentRecord = { id: randomUUID(), invoiceId: input.invoiceId, amount: input.amount, method: input.method, reference: input.reference ?? null, reconciled: false };
    this.memoryPayments.set(record.id, record);
    return record;
  }
}
