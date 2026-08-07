import { pgSchema, uuid, text, numeric, jsonb, timestamp, date, boolean } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { projects, customers } from './core';

export const commerceSchema = pgSchema('commerce');

export const quotes = commerceSchema.table('quotes', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  customerId: uuid('customer_id').notNull().references(() => customers.id),
  quoteNumber: text('quote_number').unique().notNull(),
  status: text('status').notNull().default('draft'),
  lineItems: jsonb('line_items').notNull().default(sql`'[]'::jsonb`),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0'),
  tax: numeric('tax', { precision: 12, scale: 2 }).notNull().default('0'),
  total: numeric('total', { precision: 12, scale: 2 }).notNull().default('0'),
  currency: text('currency').notNull().default('ZAR'),
  validUntil: date('valid_until'),
  pdfUrl: text('pdf_url'),
  qrPayload: text('qr_payload'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = commerceSchema.table('invoices', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  quoteId: uuid('quote_id').references(() => quotes.id),
  invoiceNumber: text('invoice_number').unique().notNull(),
  type: text('type').notNull(),
  status: text('status').notNull().default('draft'),
  lineItems: jsonb('line_items').notNull().default(sql`'[]'::jsonb`),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0'),
  tax: numeric('tax', { precision: 12, scale: 2 }).notNull().default('0'),
  total: numeric('total', { precision: 12, scale: 2 }).notNull().default('0'),
  amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull().default('0'),
  dueDate: date('due_date'),
  pdfUrl: text('pdf_url'),
  qrPayload: text('qr_payload'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const payments = commerceSchema.table('payments', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  method: text('method').notNull(),
  reference: text('reference'),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  reconciled: boolean('reconciled').notNull().default(false),
});

export const receipts = commerceSchema.table('receipts', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id),
  receiptNumber: text('receipt_number').unique().notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  method: text('method').notNull(),
  paidAt: timestamp('paid_at', { withTimezone: true }).notNull(),
  pdfUrl: text('pdf_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
