import { getTableConfig } from 'drizzle-orm/pg-core';
import { users, customers, projects } from './core';
import { quotes, invoices, payments, receipts } from './commerce';

describe('core & commerce schema bindings', () => {
  it('users table matches init.sql column names', () => {
    const config = getTableConfig(users);
    expect(config.name).toBe('users');
    expect(config.schema).toBe('core');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'email', 'name', 'role', 'password_hash', 'created_at']),
    );
  });

  it('customers table matches init.sql column names', () => {
    const config = getTableConfig(customers);
    expect(config.name).toBe('customers');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'business_name', 'industry', 'contact_name', 'email', 'phone', 'whatsapp', 'address', 'created_at', 'updated_at']),
    );
  });

  it('projects table matches init.sql column names', () => {
    const config = getTableConfig(projects);
    expect(config.name).toBe('projects');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'customer_id', 'name', 'slug', 'status', 'portal_token', 'qr_code_url', 'owner_id', 'created_at', 'updated_at', 'closed_at']),
    );
  });

  it('quotes table matches init.sql column names', () => {
    const config = getTableConfig(quotes);
    expect(config.name).toBe('quotes');
    expect(config.schema).toBe('commerce');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'project_id', 'customer_id', 'quote_number', 'status', 'line_items', 'subtotal', 'tax', 'total', 'currency', 'valid_until', 'pdf_url', 'qr_payload', 'created_at']),
    );
  });

  it('invoices table matches init.sql column names', () => {
    const config = getTableConfig(invoices);
    expect(config.name).toBe('invoices');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'project_id', 'quote_id', 'invoice_number', 'type', 'status', 'line_items', 'subtotal', 'tax', 'total', 'amount_paid', 'due_date', 'pdf_url', 'qr_payload', 'created_at']),
    );
  });

  it('payments table matches init.sql column names', () => {
    const config = getTableConfig(payments);
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'invoice_id', 'amount', 'method', 'reference', 'received_at', 'reconciled']),
    );
  });

  it('receipts table matches init.sql column names', () => {
    const config = getTableConfig(receipts);
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'invoice_id', 'receipt_number', 'amount', 'method', 'paid_at', 'pdf_url', 'created_at']),
    );
  });
});
