import { HttpAiGatewayClient, NotImplementedAiGatewayClient } from './client';

describe('HttpAiGatewayClient', () => {
  const originalFetch = global.fetch;

  afterEach(() => { global.fetch = originalFetch; });

  it('routes high-complexity work to OpenRouter and parses the real HTTP response shape', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: 'mocked OpenRouter result' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as any;
    const client = new HttpAiGatewayClient('test-key');
    const res = await client.generate({ category: 'code_reasoning', prompt: 'Refactor NestJS service', complexity: 'high' });
    expect(res.provider).toBe('openrouter');
    expect(res.text).toBe('mocked OpenRouter result');
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('openrouter.ai'), expect.objectContaining({ method: 'POST' }));
  });

  it('routes normal work to Ollama and parses the real HTTP response shape', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ response: 'mocked Ollama result' }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as any;
    const client = new HttpAiGatewayClient(undefined, 'http://ollama.test');
    const res = await client.generate({ category: 'conversation', prompt: 'Hello SAXI OS' });
    expect(res.provider).toBe('ollama');
    expect(res.text).toBe('mocked Ollama result');
    expect(global.fetch).toHaveBeenCalledWith('http://ollama.test/api/generate', expect.objectContaining({ method: 'POST' }));
  });

  it('surfaces provider failures instead of returning fake output', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response('unauthorized', { status: 401 })) as any;
    const client = new HttpAiGatewayClient('bad-key');
    await expect(client.generate({ category: 'code_reasoning', prompt: 'test', complexity: 'high' })).rejects.toThrow(/OpenRouter returned HTTP 401/);
  });
});

describe('NotImplementedAiGatewayClient', () => {
  it('explicitly reports unavailable runtime', async () => {
    const client = new NotImplementedAiGatewayClient();
    await expect(client.generate({ category: 'conversation', prompt: 'hello' })).rejects.toThrow(/runtime is not configured/);
  });
});