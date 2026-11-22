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
