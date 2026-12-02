import { createHmac } from 'node:crypto';
import { WhatsappService } from './whatsapp.service';

describe('WhatsappService (official Cloud API)', () => {
  const saved = { ...process.env };
  let service: WhatsappService;

  beforeEach(() => {
    for (const k of ['WHATSAPP_CLOUD_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'OWNER_WHATSAPP_TO']) {
      delete process.env[k];
    }
    service = new WhatsappService();
  });

  afterEach(() => {
    process.env = { ...saved };
    jest.restoreAllMocks();
  });

  it('only logs when the Cloud API is not configured', async () => {
    process.env.OWNER_WHATSAPP_TO = '+27000000000';
    const res = await service.sendOwnerApprovalAlert('Test Alert', 'Approval summary text');
    expect(res).toEqual({ sent: false, fallback: true });
  });

  it('sends through the Graph API when configured', async () => {
    process.env.WHATSAPP_CLOUD_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123';
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    const res = await service.sendMessage('whatsapp:+27 00 000 0000', 'hello');
    expect(res.sent).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/graph\.facebook\.com\/v[\d.]+\/123\/messages$/);
    expect(JSON.parse(init.body as string)).toEqual({ messaging_product: 'whatsapp', to: '27000000000', type: 'text', text: { body: 'hello' } });
  });

  it('answers the set-up handshake only with the right verify token', () => {
    process.env.WHATSAPP_VERIFY_TOKEN = 'verify-me';
    expect(service.verifySubscription('subscribe', 'verify-me', 'abc')).toBe('abc');
    expect(service.verifySubscription('subscribe', 'wrong', 'abc')).toBeNull();
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    expect(service.verifySubscription('subscribe', '', 'abc')).toBeNull();
  });

  it('accepts only deliveries signed with the app secret', () => {
    process.env.WHATSAPP_APP_SECRET = 'app-secret';
    const body = Buffer.from('{"entry":[]}');
    const good = 'sha256=' + createHmac('sha256', 'app-secret').update(body).digest('hex');
    expect(service.isSignatureValid(body, good)).toBe(true);
    expect(service.isSignatureValid(body, 'sha256=' + '0'.repeat(64))).toBe(false);
    expect(service.isSignatureValid(body, undefined)).toBe(false);
    delete process.env.WHATSAPP_APP_SECRET;
    expect(service.isSignatureValid(body, good)).toBe(false);
  });

  it('lets the owner approve the oldest pending item by replying APPROVE', async () => {
    process.env.OWNER_WHATSAPP_TO = '+27000000001';
    const director = { listApprovals: jest.fn().mockResolvedValue([{ id: 'ap-1' }]), decide: jest.fn().mockResolvedValue({}) };
    service = new WhatsappService(director as never);
    await service.handleWebhook({ entry: [{ changes: [{ value: { messages: [{ from: '27000000001', type: 'text', text: { body: 'approve' } }] } }] }] });
    expect(director.decide).toHaveBeenCalledWith('ap-1', 'approve', 'Decided via WhatsApp reply');
  });

  it('never treats a customer message as an approval', async () => {
    process.env.OWNER_WHATSAPP_TO = '+27000000001';
    const director = { listApprovals: jest.fn(), decide: jest.fn() };
    service = new WhatsappService(director as never);
    await service.handleWebhook({ entry: [{ changes: [{ value: { messages: [{ from: '27999999999', type: 'text', text: { body: 'APPROVE' } }] } }] }] });
    expect(director.decide).not.toHaveBeenCalled();
  });
});
