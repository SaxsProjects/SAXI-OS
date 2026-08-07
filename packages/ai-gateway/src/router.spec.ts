import { routeTask } from './router';

describe('routeTask', () => {
  it('routes conversation tasks to llama on ollama', () => {
    expect(routeTask({ category: 'conversation' })).toEqual({
      provider: 'ollama',
      model: 'llama3.3',
      requiresApproval: false,
    });
  });

  it('routes code reasoning tasks to qwen coder', () => {
    expect(routeTask({ category: 'code_reasoning' })).toMatchObject({
      provider: 'ollama',
      model: 'qwen2.5-coder',
    });
  });

  it('routes structured extraction tasks to deepseek', () => {
    expect(routeTask({ category: 'structured_extraction' })).toMatchObject({
      provider: 'ollama',
      model: 'deepseek-coder',
    });
  });

  it('routes voice transcription to whisper regardless of complexity', () => {
    expect(routeTask({ category: 'voice_transcription', complexity: 'high' })).toMatchObject({
      model: 'whisper',
    });
  });

  it('routes voice synthesis to piper', () => {
    expect(routeTask({ category: 'voice_synthesis' })).toMatchObject({ model: 'piper' });
  });

  it('escalates high-complexity tasks to openrouter and requires approval', () => {
    const choice = routeTask({ category: 'conversation', complexity: 'high' });
    expect(choice.provider).toBe('openrouter');
    expect(choice.requiresApproval).toBe(true);
  });

  it('escalates to openrouter after 2 or more local failures even at normal complexity', () => {
    const choice = routeTask({ category: 'structured_extraction', localFailureCount: 2 });
    expect(choice.provider).toBe('openrouter');
  });

  it('does not escalate after only 1 local failure', () => {
    const choice = routeTask({ category: 'structured_extraction', localFailureCount: 1 });
    expect(choice.provider).toBe('ollama');
  });
});
