import { TaskCategory, ModelProvider, routeTask } from './router';

export interface GenerateInput {
  category: TaskCategory;
  prompt: string;
  complexity?: 'normal' | 'high';
  apiKey?: string;
  ollamaBaseUrl?: string;
  localFailureCount?: number;
}
export interface GenerateResult { text: string; model: string; provider: ModelProvider; }
export interface EmbedResult { embedding: number[]; model: string; provider: 'ollama'; }
export interface AiGatewayClient {
  generate(input: GenerateInput): Promise<GenerateResult>;
  embed(text: string, ollamaBaseUrl?: string): Promise<EmbedResult>;
}

const EMBEDDING_MODEL = 'mxbai-embed-large';
const REQUEST_TIMEOUT_MS = Number(process.env.AI_GATEWAY_TIMEOUT_MS ?? 15000);

export class HttpAiGatewayClient implements AiGatewayClient {
  private defaultOpenRouterApiKey = process.env.OPENROUTER_API_KEY ?? '';
  private defaultOllamaBaseUrl = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';

  constructor(openRouterApiKey?: string, ollamaBaseUrl?: string) {
    if (openRouterApiKey) this.defaultOpenRouterApiKey = openRouterApiKey;
    if (ollamaBaseUrl) this.defaultOllamaBaseUrl = ollamaBaseUrl;
  }

  async generate(input: GenerateInput): Promise<GenerateResult> {
    const choice = routeTask({ category: input.category, complexity: input.complexity, localFailureCount: input.localFailureCount });

    if (choice.provider === 'ollama') {
      return this.generateWithOllama(input.prompt, choice.model, input.ollamaBaseUrl ?? this.defaultOllamaBaseUrl);
    }
    return this.generateWithOpenRouter(input.prompt, choice.model, input.apiKey ?? this.defaultOpenRouterApiKey);
  }

  async embed(text: string, ollamaBaseUrl?: string): Promise<EmbedResult> {
    const baseUrl = (ollamaBaseUrl ?? this.defaultOllamaBaseUrl).replace(/\/$/, '');
    try {
      const response = await fetch(`${baseUrl}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: EMBEDDING_MODEL, prompt: text }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}`);
      const data = await response.json() as { embedding?: number[] };
      if (!data.embedding || data.embedding.length === 0) throw new Error('Ollama returned an empty embedding');
      return { embedding: data.embedding, model: EMBEDDING_MODEL, provider: 'ollama' };
    } catch (error) {
      throw new Error(`Ollama embedding failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private async generateWithOllama(prompt: string, model: string, baseUrl: string): Promise<GenerateResult> {
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt, stream: false }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}`);
      const data = await response.json() as { response?: string };
      if (!data.response) throw new Error('Ollama returned an empty response');
      return { text: data.response, model, provider: 'ollama' };
    } catch (error) {
      throw new Error(`Ollama inference failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private async generateWithOpenRouter(prompt: string, model: string, apiKey: string): Promise<GenerateResult> {
    if (!apiKey) throw new Error('OpenRouter is selected but OPENROUTER_API_KEY is not configured');
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': process.env.AI_HTTP_REFERER ?? 'http://localhost',
          'X-Title': 'SAXI-OS',
        },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`OpenRouter returned HTTP ${response.status}`);
      const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new Error('OpenRouter returned an empty response');
      return { text, model, provider: 'openrouter' };
    } catch (error) {
      throw new Error(`OpenRouter inference failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }
}

export class NotImplementedAiGatewayClient implements AiGatewayClient {
  async generate(_input: GenerateInput): Promise<GenerateResult> {
    throw new Error('AI Gateway runtime is not configured');
  }

  async embed(_text: string): Promise<EmbedResult> {
    throw new Error('AI Gateway runtime is not configured');
  }
}
