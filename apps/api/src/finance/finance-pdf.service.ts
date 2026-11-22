import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { FinanceDocument } from './finance.repository';

export interface RenderOptions {
  /** Signed PayFast checkout URL for the outstanding balance, when one can be generated. */
  payUrl?: string;
  /** Disable stream compression (tests use this to assert on the rendered text). */
  compress?: boolean;
}

const money = (n: number, currency: string) => `${currency} ${n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (iso: string) => iso.slice(0, 10);

/**
 * Renders quotes/invoices to PDF straight from persisted data — nothing on the
 * document is invented. Issuer details come from configuration (COMPANY_NAME,
 * COMPANY_DETAILS, COMPANY_EMAIL); unset fields are simply omitted.
 */
@Injectable()
export class FinancePdfService {
  render(doc: FinanceDocument, opts: RenderOptions = {}): Promise<Buffer> {
    const pdf = new PDFDocument({ size: 'A4', margin: 50, compress: opts.compress ?? true, info: { Title: `${doc.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${doc.number}` } });
    const chunks: Buffer[] = [];
    const done = new Promise<Buffer>((resolve, reject) => {
      pdf.on('data', (c: Buffer) => chunks.push(c));
      pdf.on('end', () => resolve(Buffer.concat(chunks)));
      pdf.on('error', reject);
    });

    const company = process.env.COMPANY_NAME || 'SAXS Projects';
    const details = (process.env.COMPANY_DETAILS ?? '').split('|').map((s) => s.trim()).filter(Boolean);
    const email = process.env.COMPANY_EMAIL;
    const title = doc.kind === 'invoice' ? 'INVOICE' : 'QUOTATION';
    const left = 50;
    const right = pdf.page.width - 50;
    const width = right - left;

    // Header
    pdf.font('Helvetica-Bold').fontSize(20).text(company, left, 50);
    pdf.font('Helvetica').fontSize(9).fillColor('#444');
    for (const line of details) pdf.text(line);
    if (email) pdf.text(email);
    pdf.font('Helvetica-Bold').fontSize(18).fillColor('#000').text(title, left, 50, { width, align: 'right' });
    pdf.font('Helvetica').fontSize(10)
      .text(`No: ${doc.number}`, { width, align: 'right' })
      .text(`Issued: ${date(doc.issuedAt)}`, { width, align: 'right' });
    if (doc.dueDate) pdf.text(`${doc.kind === 'invoice' ? 'Due' : 'Valid until'}: ${doc.dueDate}`, { width, align: 'right' });
    pdf.text(`Status: ${doc.status.toUpperCase()}`, { width, align: 'right' });

    // Bill to
    pdf.moveDown(2);
    const billY = Math.max(pdf.y, 150);
    pdf.font('Helvetica-Bold').fontSize(10).text(doc.kind === 'invoice' ? 'Bill to' : 'Prepared for', left, billY);
    pdf.font('Helvetica');
    if (doc.customer) {
      pdf.text(doc.customer.businessName);
      if (doc.customer.contactName) pdf.text(doc.customer.contactName);
      if (doc.customer.email) pdf.text(doc.customer.email);
    } else {
      pdf.fillColor('#888').text('Customer details not on record').fillColor('#000');
    }
    if (doc.projectName) pdf.moveDown(0.5).text(`Project: ${doc.projectName}`);
    if (doc.type) pdf.text(`Type: ${doc.type}`);

    // Line items
    pdf.moveDown(1.5);
    const amountX = right - 120;
    let y = pdf.y;
    pdf.font('Helvetica-Bold').text('Description', left, y).text('Amount', amountX, y, { width: 120, align: 'right' });
    y = pdf.y + 4;
    pdf.moveTo(left, y).lineTo(right, y).strokeColor('#999').stroke();
    pdf.font('Helvetica');
    y += 8;
    if (doc.lineItems.length === 0) {
      pdf.fillColor('#888').text('No itemised lines recorded', left, y).fillColor('#000');
      y = pdf.y + 6;
    }
    for (const item of doc.lineItems) {
      if (y > pdf.page.height - 180) { pdf.addPage(); y = 50; }
      pdf.text(String(item.description ?? ''), left, y, { width: amountX - left - 10 });
      const rowBottom = pdf.y;
      pdf.text(money(Number(item.amount) || 0, doc.currency), amountX, y, { width: 120, align: 'right' });
      y = Math.max(rowBottom, pdf.y) + 6;
    }
    pdf.moveTo(left, y).lineTo(right, y).strokeColor('#999').stroke();
    y += 10;

    // Totals
    const totals: Array<[string, number, boolean?]> = [['Subtotal', doc.subtotal], ['Tax', doc.tax], ['Total', doc.total, true]];
    if (doc.kind === 'invoice') {
      totals.push(['Paid', doc.amountPaid]);
      totals.push(['Balance due', Math.max(0, Math.round((doc.total - doc.amountPaid) * 100) / 100), true]);
    }
    for (const [label, value, bold] of totals) {
      pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, amountX - 140, y, { width: 130, align: 'right' }).text(money(value, doc.currency), amountX, y, { width: 120, align: 'right' });
      y = pdf.y + 4;
    }

    // Payment
    if (opts.payUrl) {
      pdf.moveDown(2).font('Helvetica-Bold').text('Pay online (PayFast)', left, pdf.y, { link: opts.payUrl, underline: true });
      pdf.font('Helvetica').fontSize(8).fillColor('#666').text('Payment is confirmed only after PayFast verifies it.', left);
    }

    pdf.end();
    return done;
  }
}
