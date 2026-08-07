import { HttpAiGatewayClient, NotImplementedAiGatewayClient } from './client';

describe('HttpAiGatewayClient', () => {
  it('routes to OpenRouter when complexity is high and API key is provided', async () => {
    const client = new HttpAiGatewayClient('sk-or-mock-key');
    const res = await client.generate({ category: 'code_reasoning', prompt: 'Refactor NestJS service', complexity: 'high' });

    expect(res.provider).toBe('openrouter');
    expect(res.text).toBeDefined();
  });

  it('routes to Ollama locally when complexity is normal', async () => {
    const client = new HttpAiGatewayClient();
    const res = await client.generate({ category: 'conversation', prompt: 'Hello SAXI OS' });

    expect(res.provider).toBe('ollama');
    expect(res.text).toBeDefined();
  });
});

describe('NotImplementedAiGatewayClient', () => {
  it('throws when asked to generate', async () => {
    const client = new NotImplementedAiGatewayClient();
    await expect(
      client.generate({ category: 'conversation', prompt: 'hello' }),
    ).rejects.toThrow(/HttpAiGatewayClient/);
  });
});
