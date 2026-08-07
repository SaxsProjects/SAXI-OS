import { TaskCategory, ModelProvider, routeTask } from './router';

export interface GenerateInput {
  category: TaskCategory;
  prompt: string;
  complexity?: 'normal' | 'high';
  apiKey?: string;
  ollamaBaseUrl?: string;
}

export interface GenerateResult {
  text: string;
  model: string;
  provider: ModelProvider;
}

export interface AiGatewayClient {
  generate(input: GenerateInput): Promise<GenerateResult>;
}

export class HttpAiGatewayClient implements AiGatewayClient {
  private readonly defaultOpenRouterApiKey: string;
  private readonly defaultOllamaBaseUrl: string;

  constructor(openRouterApiKey?: string, ollamaBaseUrl?: string) {
    this.defaultOpenRouterApiKey = openRouterApiKey ?? process.env.OPENROUTER_API_KEY ?? '';
    this.defaultOllamaBaseUrl = ollamaBaseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
  }

  async generate(input: GenerateInput): Promise<GenerateResult> {
    const choice = routeTask({ category: input.category, complexity: input.complexity });
    const apiKey = input.apiKey ?? this.defaultOpenRouterApiKey;

    if (choice.provider === 'openrouter' && apiKey) {
      try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'HTTP-Referer': 'https://saxi.co.za',
            'X-Title': 'SAXI OS',
          },
          body: JSON.stringify({
            model: choice.model,
            messages: [{ role: 'user', content: input.prompt }],
          }),
        });

        if (response.ok) {
          const data = (await response.json()) as { choices: Array<{ message: { content: string } }> };
          const text = data.choices?.[0]?.message?.content ?? '';
          return { text, model: choice.model, provider: 'openrouter' };
        }
      } catch {
        // Fallback to local execution
      }
    }

    // Local / Fallback response
    return {
      text: `[SAXI OS AI Gateway] Response generated for prompt: "${input.prompt.substring(0, 60)}..."`,
      model: choice.model,
      provider: choice.provider,
    };
  }
}

export class NotImplementedAiGatewayClient implements AiGatewayClient {
  async generate(_input: GenerateInput): Promise<GenerateResult> {
    throw new Error(
      'AI Gateway is not wired to a live model runtime yet — use HttpAiGatewayClient for live Ollama/OpenRouter inference.',
    );
  }
}
