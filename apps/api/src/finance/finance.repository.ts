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
