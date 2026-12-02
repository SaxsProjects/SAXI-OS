import { Test } from '@nestjs/testing';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from '../finance/finance.module';
import { FinanceRepository } from '../finance/finance.repository';
import { payfastSignature } from '../finance/finance.service';
import { PayfastItnService } from '../finance/payfast-itn.service';
import { SalesModule } from '../sales/sales.module';
import { SalesService } from '../sales/sales.service';
import { EmailService } from './email.service';

const ENV_KEYS = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'LEAD_NOTIFY_EMAIL', 'COMPANY_NAME', 'COMPANY_EMAIL',
  'PAYFAST_MERCHANT_ID', 'PAYFAST_PASSPHRASE', 'PAYFAST_VERIFY_SOURCE_IP', 'PAYFAST_MERCHANT_KEY'];
const zoho = () => Object.assign(process.env, { SMTP_HOST: 'smtppro.zoho.com', SMTP_USER: 'hello@saxsprojects.co.za', SMTP_PASSWORD: 'app-pass' });
const accepted = (to: string) => ({ messageId: '<m>', accepted: [to], rejected: [] });

afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  jest.restoreAllMocks();
});

describe('payment confirmation after a verified PayFast payment', () => {
  const PASSPHRASE = 'test-passphrase';
  let itn: PayfastItnService;
  let repo: FinanceRepository;
  let email: EmailService;
  let invoiceId: string;

  const signedItn = (): Array<[string, string]> => {
    const fields: Array<[string, string]> = Object.entries({
      m_payment_id: invoiceId, pf_payment_id: '555001', payment_status: 'COMPLETE', item_name: 'Invoice INV-7001',
      item_description: '', amount_gross: '1400.00', amount_fee: '-32.20', amount_net: '1367.80', name_first: 'Thandi',
      name_last: 'M', email_address: 'thandi@example.com', merchant_id: '10000100',
    });
    return [...fields, ['signature', payfastSignature(fields, PASSPHRASE, true)]];
  };

  beforeEach(async () => {
    Object.assign(process.env, { PAYFAST_MERCHANT_ID: '10000100', PAYFAST_PASSPHRASE: PASSPHRASE, PAYFAST_VERIFY_SOURCE_IP: 'false' });
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    itn = moduleRef.get(PayfastItnService);
    repo = moduleRef.get(FinanceRepository);
    email = moduleRef.get(EmailService);
    invoiceId = (await repo.insertInvoice({ projectId: 'p', invoiceNumber: 'INV-7001', type: 'deposit', lineItems: [{ description: 'Deposit', amount: 1400 }], subtotal: 1400, tax: 0, total: 1400 })).id;
    jest.spyOn(itn, 'validateWithPayfast').mockResolvedValue(true);
  });

  it('emails the payer a confirmation with the updated invoice PDF', async () => {
    zoho();
    const send = jest.spyOn(email, 'send').mockResolvedValue(accepted('thandi@example.com'));
    const out = await itn.handle(signedItn(), '127.0.0.1');
    expect(out).toMatchObject({ ok: true, action: 'recorded', invoiceStatus: 'paid' });
    const msg = send.mock.calls[0][0];
    expect(msg.to).toBe('thandi@example.com');
    expect(msg.subject).toContain('INV-7001');
    expect(msg.text).toContain('ZAR 1400.00');
    expect(msg.text).toContain('paid in full');
    expect(msg.text).toContain('RCPT-PF-555001');
    expect(msg.attachments?.[0].content.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('still acknowledges the verified payment when the email fails', async () => {
    zoho();
    jest.spyOn(email, 'send').mockRejectedValue(new Error('SMTP down'));
    const out = await itn.handle(signedItn(), '127.0.0.1');
    expect(out).toMatchObject({ ok: true, action: 'recorded' });
    expect((await repo.getInvoice(invoiceId))?.status).toBe('paid');
  });

  it('skips the email quietly when SMTP is not configured', async () => {
    const send = jest.spyOn(email, 'send');
    const out = await itn.handle(signedItn(), '127.0.0.1');
    expect(out).toMatchObject({ ok: true, action: 'recorded' });
    expect(send).not.toHaveBeenCalled();
    expect(await itn.sendPaymentConfirmation(invoiceId, 1, 'r', undefined, 'x@example.com')).toBe('skipped');
  });
});

describe('new lead notifications', () => {
  const lead = { contactName: 'Sipho Dube', businessName: 'Dube Transport', email: 'sipho@example.com', phone: '0821234567', serviceInterest: 'Booking system', notes: 'Need it by March' };
  let sales: SalesService;
  let email: EmailService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule, SalesModule] }).compile();
    sales = moduleRef.get(SalesService);
    email = moduleRef.get(EmailService);
  });

  it('emails the business and acknowledges the client', async () => {
    zoho();
    process.env.LEAD_NOTIFY_EMAIL = 'leads@saxsprojects.co.za';
    const send = jest.spyOn(email, 'send').mockImplementation(async (m) => accepted(m.to));
    const out = await sales.handleLead(lead);
    expect(out.notifications).toEqual({ owner: 'sent', customer: 'sent' });
    const [owner, customer] = send.mock.calls.map((c) => c[0]);
    expect(owner.to).toBe('leads@saxsprojects.co.za');
    expect(owner.replyTo).toBe('sipho@example.com');
    expect(owner.subject).toContain('Dube Transport');
    expect(owner.text).toContain('Need it by March');
    expect(customer.to).toBe('sipho@example.com');
    expect(customer.text).toContain('written quotation');
  });

  it('keeps the lead when email fails, and reports it', async () => {
    zoho();
    process.env.LEAD_NOTIFY_EMAIL = 'leads@saxsprojects.co.za';
    jest.spyOn(email, 'send').mockRejectedValue(new Error('SMTP down'));
    const out = await sales.handleLead(lead);
    expect(out.taskId).toBeTruthy();
    expect(out.notifications).toEqual({ owner: 'failed', customer: 'failed' });
  });

  it('skips notifications when SMTP is not configured', async () => {
    const out = await sales.handleLead(lead);
    expect(out.notifications).toEqual({ owner: 'skipped', customer: 'skipped' });
  });
});
