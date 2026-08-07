import { NotImplementedAiGatewayClient } from './client';

describe('NotImplementedAiGatewayClient', () => {
  it('throws a Phase 1 message when asked to generate', async () => {
    const client = new NotImplementedAiGatewayClient();
    await expect(
      client.generate({ category: 'conversation', prompt: 'hello' }),
    ).rejects.toThrow(/Phase 1/);
  });
});
