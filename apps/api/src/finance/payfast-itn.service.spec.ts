import { Test } from '@nestjs/testing';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from './finance.module';
import { FinanceRepository } from './finance.repository';
import { FinanceService, payfastSignature } from './finance.service';
import { PayfastItnService } from './payfast-itn.service';

const PASSPHRASE = 'test-passphrase';

function signedItn(fields: Array<[string, string]>, passphrase = PASSPHRASE): Array<[string, string]> {
  return [...fields, ['signature', payfastSignature(fields, passphrase, true)]];
}

describe('PayfastItnService', () => {
  let itn: PayfastItnService;
  let repo: FinanceRepository;
  let invoiceId: string;
  let validateSpy: jest.SpyInstance;

  const baseFields = (overrides: Record<string, string> = {}): Array<[string, string]> => {
    const f: Record<string, string> = {
      m_payment_id: invoiceId, pf_payment_id: '1089250', payment_status: 'COMPLETE',
      item_name: 'Invoice INV-9001', item_description: '', amount_gross: '3450.00', amount_fee: '-79.35',
      amount_net: '3370.65', name_first: 'Test', name_last: 'Buyer', email_address: 'buyer@example.com',
      merchant_id: '10000100', ...overrides,
    };
    return Object.entries(f);
  };

  beforeEach(async () => {
    process.env.PAYFAST_MERCHANT_ID = '10000100';
    process.env.PAYFAST_PASSPHRASE = PASSPHRASE;
    process.env.PAYFAST_VERIFY_SOURCE_IP = 'false';
    delete process.env.PAYFAST_MERCHANT_KEY;
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    itn = moduleRef.get(PayfastItnService);
    repo = moduleRef.get(FinanceRepository);
    invoiceId = (await repo.insertInvoice({ projectId: 'p1', invoiceNumber: 'INV-9001', type: 'deposit', lineItems: [], subtotal: 3000, tax: 450, total: 3450 })).id;
    validateSpy = jest.spyOn(itn, 'validateWithPayfast').mockResolvedValue(true);
  });

  afterEach(() => {
    delete process.env.PAYFAST_MERCHANT_ID;
    delete process.env.PAYFAST_PASSPHRASE;
    delete process.env.PAYFAST_VERIFY_SOURCE_IP;
    jest.restoreAllMocks();
  });

  it('records a fully verified COMPLETE payment, marks the invoice paid and issues a receipt', async () => {
    const out = await itn.handle(signedItn(baseFields()), '127.0.0.1');
    expect(out).toMatchObject({ ok: true, action: 'recorded', invoiceStatus: 'paid', receiptNumber: 'RCPT-PF-1089250' });
    expect((await repo.getInvoice(invoiceId))?.status).toBe('paid');
    expect(validateSpy).toHaveBeenCalledWith(expect.stringContaining(`m_payment_id=${invoiceId}`));
  });

  it('is idempotent: a replayed ITN does not double-count the payment', async () => {
    await itn.handle(signedItn(baseFields()), '127.0.0.1');
    const replay = await itn.handle(signedItn(baseFields()), '127.0.0.1');
    expect(replay).toMatchObject({ ok: true, action: 'duplicate' });
    expect((await repo.getInvoice(invoiceId))?.amountPaid).toBe(3450);
  });

  it('an unreconciled row with the same reference cannot suppress the real verified payment', async () => {
    await repo.insertPayment({ invoiceId, amount: 3450, method: 'payfast', reference: '1089250' });
    const out = await itn.handle(signedItn(baseFields()), '127.0.0.1');
    expect(out).toMatchObject({ ok: true, action: 'recorded', invoiceStatus: 'paid' });
  });

  it('rejects a tampered amount (signature no longer matches)', async () => {
    const fields = signedItn(baseFields());
    const tampered = fields.map(([k, v]) => (k === 'amount_gross' ? [k, '1.00'] : [k, v])) as Array<[string, string]>;
    expect(await itn.handle(tampered, '127.0.0.1')).toEqual({ ok: false, reason: 'Signature mismatch' });
    expect((await repo.getInvoice(invoiceId))?.status).toBe('draft');
  });

  it('rejects a correctly signed ITN whose amount does not match the invoice', async () => {
    const out = await itn.handle(signedItn(baseFields({ amount_gross: '100.00' })), '127.0.0.1');
    expect(out.ok).toBe(false);
    expect((await repo.getInvoice(invoiceId))?.status).toBe('draft');
  });

  it('rejects when PayFast server validation does not return VALID', async () => {
    validateSpy.mockResolvedValue(false);
    const out = await itn.handle(signedItn(baseFields()), '127.0.0.1');
    expect(out).toEqual({ ok: false, reason: 'PayFast server validation did not return VALID' });
    expect((await repo.getInvoice(invoiceId))?.status).toBe('draft');
  });

  it('rejects a signature made without our passphrase', async () => {
    expect((await itn.handle(signedItn(baseFields(), 'wrong'), '127.0.0.1')).ok).toBe(false);
  });

  it('rejects another merchant_id', async () => {
    expect((await itn.handle(signedItn(baseFields({ merchant_id: '999' })), '127.0.0.1'))).toEqual({ ok: false, reason: 'merchant_id does not match this account' });
  });

  it('rejects non-PayFast source IPs when IP verification is on', async () => {
    process.env.PAYFAST_VERIFY_SOURCE_IP = 'true';
    jest.spyOn(itn, 'isPayfastSource').mockResolvedValue(false);
    expect((await itn.handle(signedItn(baseFields()), '203.0.113.9')).ok).toBe(false);
  });

  it('acknowledges but does not record a non-COMPLETE status', async () => {
    const out = await itn.handle(signedItn(baseFields({ payment_status: 'CANCELLED' })), '127.0.0.1');
    expect(out).toMatchObject({ ok: true, action: 'ignored' });
    expect((await repo.getInvoice(invoiceId))?.status).toBe('draft');
  });

  it('parses a raw urlencoded body preserving field order and decoding +', () => {
    expect(PayfastItnService.parseBody('b=2&a=hello+world&c=')).toEqual([['b', '2'], ['a', 'hello world'], ['c', '']]);
  });
});

describe('FinanceService PayFast URL', () => {
  afterEach(() => {
    for (const k of ['PAYFAST_MERCHANT_ID', 'PAYFAST_MERCHANT_KEY', 'PAYFAST_RETURN_URL', 'PAYFAST_CANCEL_URL', 'PAYFAST_NOTIFY_URL']) delete process.env[k];
  });

  it('includes merchant_key and m_payment_id, in PayFast attribute order, with a verifiable signature', async () => {
    Object.assign(process.env, {
      PAYFAST_MERCHANT_ID: '10000100', PAYFAST_MERCHANT_KEY: '46f0cd694581a',
      PAYFAST_RETURN_URL: 'https://x.test/ok', PAYFAST_CANCEL_URL: 'https://x.test/cancel', PAYFAST_NOTIFY_URL: 'https://x.test/notify',
    });
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    const url = new URL(moduleRef.get(FinanceService).generatePayFastUrl(100, 'Invoice A', undefined, 'inv-1'));
    const keys = Array.from(url.searchParams.keys());
    expect(keys).toEqual(['merchant_id', 'merchant_key', 'return_url', 'cancel_url', 'notify_url', 'm_payment_id', 'amount', 'item_name', 'signature']);
    const fields = Array.from(url.searchParams.entries()).filter(([k]) => k !== 'signature');
    expect(url.searchParams.get('signature')).toBe(payfastSignature(fields, ''));
  });
});
