import { WhatsappService } from './whatsapp.service';

describe('WhatsappService', () => {
  let service: WhatsappService;

  beforeEach(() => {
    service = new WhatsappService();
  });

  it('provides QR code state when uninitialized', () => {
    const res = service.getQrCode();
    expect(res.connected).toBe(false);
  });

  it('handles fallback message logging cleanly in test environment', async () => {
    const res = await service.sendOwnerApprovalAlert('Test Alert', 'Approval summary text');
    expect(res.fallback).toBe(true);
  });
});
