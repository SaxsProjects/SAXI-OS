import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AgentsModule } from '../agents/agents.module';
import { AuditService } from '../audit/audit.service';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from '../finance/finance.module';
import { FinanceRepository } from '../finance/finance.repository';
import { FinanceService } from '../finance/finance.service';
import { EmailService } from './email.service';

const SMTP_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_FROM_NAME', 'COMPANY_NAME', 'COMPANY_EMAIL'];
const zoho = () =>
  Object.assign(process.env, { SMTP_HOST: 'smtppro.zoho.com', SMTP_PORT: '465', SMTP_USER: 'hello@saxsprojects.co.za', SMTP_PASSWORD: 'app-specific' });

const fakeTransport = (accepted: string[] = ['client@example.com']) => ({
  sendMail: jest.fn().mockResolvedValue({ messageId: '<abc@zoho>', accepted, rejected: [] }),
  verify: jest.fn().mockResolvedValue(true),
});

afterEach(() => {
  for (const k of SMTP_KEYS) delete process.env[k];
  jest.restoreAllMocks();
});

describe('EmailService', () => {
  it('refuses to report success when SMTP is not configured', async () => {
    const service = new EmailService();
    expect(service.isConfigured()).toBe(false);
    await expect(service.send({ to: 'a@b.co', subject: 's', text: 't' })).rejects.toThrow(ServiceUnavailableException);
  });

  it('sends from the logged-in Zoho mailbox by default (Zoho rejects other senders)', async () => {
    zoho();
    process.env.COMPANY_NAME = 'SaxsProjects';
    const transport = fakeTransport();
    jest.spyOn(EmailService.prototype as any, 'createTransport').mockReturnValue(transport);
    const result = await new EmailService().send({ to: 'client@example.com', subject: 'Hi\r\nBcc: x@evil', text: 'Body' });

    const mail = transport.sendMail.mock.calls[0][0];
    expect(mail.from).toEqual({ name: 'SaxsProjects', address: 'hello@saxsprojects.co.za' });
    expect(mail.subject).toBe('Hi Bcc: x@evil'); // header injection neutralised
    expect(result).toEqual({ messageId: '<abc@zoho>', accepted: ['client@example.com'], rejected: [] });
  });

  it('uses SSL on 465 and STARTTLS on 587', () => {
    zoho();
    const ssl = (new EmailService() as any).createTransport();
    expect(ssl.options).toMatchObject({ host: 'smtppro.zoho.com', port: 465, secure: true });
    process.env.SMTP_PORT = '587';
    const starttls = (new EmailService() as any).createTransport();
    expect(starttls.options).toMatchObject({ port: 587, secure: false, requireTLS: true });
  });

  it('throws when the server accepts no recipients', async () => {
    zoho();
    jest.spyOn(EmailService.prototype as any, 'createTransport').mockReturnValue(fakeTransport([]));
    await expect(new EmailService().send({ to: 'client@example.com', subject: 's', text: 't' })).rejects.toThrow(/rejected/);
  });

  it('rejects an invalid recipient before contacting the server', async () => {
    zoho();
    const transport = fakeTransport();
    jest.spyOn(EmailService.prototype as any, 'createTransport').mockReturnValue(transport);
    await expect(new EmailService().send({ to: 'not-an-email', subject: 's', text: 't' })).rejects.toThrow(BadRequestException);
    expect(transport.sendMail).not.toHaveBeenCalled();
  });
});

describe('FinanceService.emailDocument', () => {
  const setup = async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    return {
      service: moduleRef.get(FinanceService),
      repo: moduleRef.get(FinanceRepository),
      email: moduleRef.get(EmailService),
      audit: moduleRef.get(AuditService),
    };
  };

  it('emails the invoice PDF and records it in the audit log', async () => {
    zoho();
    const { service, repo, email, audit } = await setup();
    const send = jest.spyOn(email, 'send').mockResolvedValue({ messageId: '<m1>', accepted: ['client@example.com'], rejected: [] });
    const record = jest.spyOn(audit, 'record').mockResolvedValue();
    const inv = await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV-77', type: 'deposit', lineItems: [{ description: 'Deposit', amount: 1400 }], subtotal: 1400, tax: 0, total: 1400 });

    const out = await service.emailDocument('invoice', inv.id, { to: 'client@example.com' }, 'owner');

    expect(out).toMatchObject({ sent: true, to: 'client@example.com', messageId: '<m1>' });
    const msg = send.mock.calls[0][0];
    expect(msg.subject).toContain('Invoice INV-77');
    expect(msg.text).toContain('1400.00');
    expect(msg.attachments?.[0].filename).toBe('Invoice-INV-77.pdf');
    expect(msg.attachments?.[0].content.subarray(0, 5).toString()).toBe('%PDF-');
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ action: 'finance.invoice_emailed', entityId: inv.id }));
  });

  it('needs a recipient when the document has no customer email', async () => {
    zoho();
    const { service, repo } = await setup();
    const q = await repo.insertQuote({ projectId: 'p', customerId: 'c', quoteNumber: 'Q-1', lineItems: [], subtotal: 1, tax: 0, total: 1 });
    await expect(service.emailDocument('quote', q.id, {}, 'owner')).rejects.toThrow(/no customer email/);
  });

  it('says plainly that nothing was sent when email is not configured', async () => {
    const { service, repo } = await setup();
    const inv = await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV-78', type: 'deposit', lineItems: [], subtotal: 1, tax: 0, total: 1 });
    await expect(service.emailDocument('invoice', inv.id, { to: 'client@example.com' }, 'owner')).rejects.toThrow(/Nothing was sent/);
  });
});
