export type ModelProvider = 'ollama' | 'openrouter';

export type TaskCategory =
  | 'conversation'
  | 'code_reasoning'
  | 'structured_extraction'
  | 'voice_transcription'
  | 'voice_synthesis'
  | 'image_generation'
  | 'video_generation';

export interface ModelChoice {
  provider: ModelProvider;
  model: string;
  requiresApproval: boolean;
}

export interface RouteTaskInput {
  category: TaskCategory;
  complexity?: 'normal' | 'high';
  localFailureCount?: number;
}

type LocalCategory = 'conversation' | 'code_reasoning' | 'structured_extraction';

const LOCAL_ROUTING_TABLE: Record<LocalCategory, ModelChoice> = {
  conversation: { provider: 'ollama', model: 'llama3.3', requiresApproval: false },
  code_reasoning: { provider: 'ollama', model: 'qwen2.5-coder', requiresApproval: false },
  structured_extraction: { provider: 'ollama', model: 'deepseek-coder', requiresApproval: false },
};

export function routeTask(input: RouteTaskInput): ModelChoice {
  if (input.category === 'voice_transcription') {
    return { provider: 'ollama', model: 'whisper', requiresApproval: false };
  }
  if (input.category === 'voice_synthesis') {
    return { provider: 'ollama', model: 'piper', requiresApproval: false };
  }
  if (input.category === 'image_generation') {
    return { provider: 'ollama', model: 'stable-diffusion-xl', requiresApproval: false };
  }
  if (input.category === 'video_generation') {
    return { provider: 'ollama', model: 'animatediff-v3', requiresApproval: true };
  }

  const shouldEscalate =
    input.complexity === 'high' || (input.localFailureCount ?? 0) >= 2;

  if (shouldEscalate) {
    return { provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free', requiresApproval: true };
  }

  return LOCAL_ROUTING_TABLE[input.category];
}

