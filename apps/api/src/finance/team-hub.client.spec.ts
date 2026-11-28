import { BadGatewayException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceController } from './finance.controller';
import { FinanceModule } from './finance.module';
import { TeamHubClient } from './team-hub.client';

describe('Team Hub as the system of record for money', () => {
  let client: TeamHubClient;
  let controller: FinanceController;
  const calls: { url: string; init?: RequestInit }[] = [];

  beforeEach(async () => {
    calls.length = 0;
    process.env.TEAM_HUB_URL = 'https://api.example.test/';
    process.env.TEAM_HUB_API_KEY = 'sphub_test_key';
    delete process.env.PAYFAST_MERCHANT_ID;
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, FinanceModule] }).compile();
    client = moduleRef.get(TeamHubClient);
    controller = moduleRef.get(FinanceController);
    client.useFetch(async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(init?.method === 'POST' ? { id: 7, status: 'draft' } : [{ id: 1, status: 'issued' }]), { status: 200 });
    });
  });

  afterEach(() => {
    delete process.env.TEAM_HUB_URL;
    delete process.env.TEAM_HUB_API_KEY;
  });

  it('reads from the hub with the key in a header, never the URL', async () => {
    await expect(controller.hubInvoices()).resolves.toEqual([{ id: 1, status: 'issued' }]);
    expect(calls[0].url).toBe('https://api.example.test/api/integrations/v1/invoices');
    expect(calls[0].url).not.toContain('sphub_');
    expect((calls[0].init?.headers as Record<string, string>)['X-Api-Key']).toBe('sphub_test_key');
  });

  it('saves only a draft proposal', async () => {
    await expect(controller.hubDraftProposal({ client_id: 3, title: 'Website for a salon' })).resolves.toEqual({ id: 7, status: 'draft' });
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].url).toMatch(/\/proposals$/);
  });

  it('refuses to keep its own invoices, quotes or payments once the hub is connected', () => {
    expect(() => controller.createInvoice({ projectId: 'p', invoiceNumber: 'INV-1', type: 'deposit', subtotal: 1, tax: 0, total: 1 } as never)).toThrow(ConflictException);
    expect(() => controller.createQuote({} as never)).toThrow(ConflictException);
    expect(() => controller.recordPayment({} as never)).toThrow(ConflictException);
  });

  it('reports a hub refusal without leaking the key', async () => {
    client.useFetch(async () => new Response(JSON.stringify({ detail: 'This key does not have the invoices:read scope' }), { status: 403 }));
    const err = await controller.hubInvoices().catch((e) => e);
    expect(err).toBeInstanceOf(BadGatewayException);
    expect(String(err.message)).toContain('invoices:read');
    expect(String(err.message)).not.toContain('sphub_test_key');
  });

  it('drops any personal field even if the hub sends one', async () => {
    client.useFetch(async () =>
      new Response(JSON.stringify([{ id: 4, status: 'new', name: 'Sipho Dube', email: 'sipho@example.com', phone: '0731112222', message: 'call me', nested: { a: 1 } }]), { status: 200 }),
    );
    const rows = await controller.hubEnquiries();
    expect(rows).toEqual([{ id: 4, status: 'new' }]);
    expect(JSON.stringify(rows)).not.toMatch(/Sipho|sipho@|0731112222|call me/);
  });

  it('needs https and both settings', async () => {
    process.env.TEAM_HUB_URL = 'http://evil.example';
    await expect(client.clients()).rejects.toBeInstanceOf(ServiceUnavailableException);
    delete process.env.TEAM_HUB_API_KEY;
    await expect(client.clients()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
