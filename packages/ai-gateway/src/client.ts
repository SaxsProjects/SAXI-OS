import { TaskCategory, ModelProvider } from './router';

export interface GenerateInput {
  category: TaskCategory;
  prompt: string;
  complexity?: 'normal' | 'high';
}

export interface GenerateResult {
  text: string;
  model: string;
  provider: ModelProvider;
}

export interface AiGatewayClient {
  generate(input: GenerateInput): Promise<GenerateResult>;
}

export class NotImplementedAiGatewayClient implements AiGatewayClient {
  async generate(_input: GenerateInput): Promise<GenerateResult> {
    throw new Error(
      'AI Gateway is not wired to a live model runtime yet — this lands in Phase 1 (Ollama/OpenRouter HTTP wiring).',
    );
  }
}
